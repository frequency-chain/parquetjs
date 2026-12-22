import * as parquet_codec from './codec';
import * as parquet_compression from './compression';
import * as parquet_types from './types';
import { SchemaDefinition, ParquetField, RepetitionType, FieldDefinition, PrimitiveType } from './declare';
import { LogicalType } from '../gen-nodejs/parquet_types';
import { JSONSchema4 } from 'json-schema';
import { fromJsonSchema } from './jsonSchema';

/**
 * A parquet file schema
 */
export class ParquetSchema {
  schema: SchemaDefinition;
  fields: Record<string, ParquetField>;
  fieldList: ParquetField[];

  /**
   * Create a new schema from JSON Schema (json-schema.org)
   */
  static fromJsonSchema(jsonSchema: JSONSchema4) {
    const schema: SchemaDefinition = fromJsonSchema(jsonSchema);
    return new ParquetSchema(schema);
  }

  /**
   * Create a new schema from a JSON schema definition
   */
  constructor(schema: SchemaDefinition) {
    this.schema = schema;
    this.fields = buildFields(schema);
    this.fieldList = listFields(this.fields);
  }

  /**
   * Retrieve a field definition
   */
  findField(path: string | string[]) {
    if (typeof path === 'string') {
      path = path.split(',');
    } else {
      path = path.slice(0); // clone array
    }

    let n = this.fields;
    for (; path.length > 1; path.shift()) {
      const fields = n[path[0]]?.fields;
      if (isDefined(fields)) {
        n = fields;
      }
    }

    return n[path[0]];
  }

  /**
   * Retrieve a field definition and all the field's ancestors
   */
  findFieldBranch(path: string | string[]) {
    if (typeof path === 'string') {
      path = path.split(',');
    }

    const branch = [];
    let n = this.fields;
    for (; path.length > 0; path.shift()) {
      branch.push(n[path[0]]);

      const fields = n[path[0]].fields;
      if (path.length > 1 && isDefined(fields)) {
        n = fields;
      }
    }

    return branch;
  }
}

function buildFields(schema: SchemaDefinition, rLevelParentMax?: number, dLevelParentMax?: number, path?: string[]) {
  if (!rLevelParentMax) {
    rLevelParentMax = 0;
  }

  if (!dLevelParentMax) {
    dLevelParentMax = 0;
  }

  if (!path) {
    path = [];
  }

  const fieldList: Record<string, ParquetField> = {};
  let fieldErrors: string[] = [];
  for (const name in schema) {
    const opts = schema[name];

    /* field repetition type */
    const required = !opts.optional;
    const repeated = !!opts.repeated;
    let rLevelMax = rLevelParentMax;
    let dLevelMax = dLevelParentMax;

    let repetitionType: RepetitionType = 'REQUIRED';
    if (!required) {
      repetitionType = 'OPTIONAL';
      ++dLevelMax;
    }

    if (repeated) {
      repetitionType = 'REPEATED';
      ++rLevelMax;

      if (required) {
        ++dLevelMax;
      }
    }

    const nameWithPath = path.concat(`${name}` || 'missing name').join('.');

    /* nested field */

    if (opts.fields) {
      fieldList[name] = {
        name: name,
        path: path.concat(name),
        repetitionType: repetitionType,
        rLevelMax: rLevelMax,
        dLevelMax: dLevelMax,
        isNested: true,
        statistics: opts.statistics,
        fieldCount: Object.keys(opts.fields).length,
        fields: buildFields(opts.fields, rLevelMax, dLevelMax, path.concat(name)),
        logicalType: opts.logicalType,
      };

      if (opts.type == 'LIST' || opts.type == 'MAP') fieldList[name].originalType = opts.type;

      if (opts.logicalType) {
        fieldErrors = fieldErrors.concat(
          errorsForLogicalType(opts.logicalType, fieldList[name], opts.type, nameWithPath)
        );
      }

      continue;
    }

    // A DECIMAL logical type gives the precision and scale the field leaves out
    if (opts.logicalType?.DECIMAL) {
      opts.precision ??= opts.logicalType.DECIMAL.precision;
      opts.scale ??= opts.logicalType.DECIMAL.scale;
    }

    // A TIME logical type picks the primitive type from its unit, so the unit is checked first
    if (opts.logicalType?.TIME && unitCount(opts.logicalType.TIME.unit) !== 1) {
      fieldErrors.push(`invalid logical type TIME for Column: ${nameWithPath}, ${UNIT_ERROR}`);
      continue;
    }

    const typeDef = opts.type ? parquet_types.getParquetTypeDataObject(opts.type, opts) : undefined;
    if (!typeDef) {
      fieldErrors.push(`Invalid parquet type: ${opts.type || 'missing type'}, for Column: ${nameWithPath}`);
      continue;
    }

    /* field encoding */
    if (!opts.encoding) {
      opts.encoding = 'PLAIN';
    }

    if (!(opts.encoding in parquet_codec)) {
      fieldErrors.push(`Unsupported parquet encoding: ${opts.encoding}, for Column: ${nameWithPath}`);
    }

    if (!opts.compression) {
      opts.compression = 'UNCOMPRESSED';
    }

    if (!(opts.compression in parquet_compression.PARQUET_COMPRESSION_METHODS)) {
      fieldErrors.push(`Unsupported compression method: ${opts.compression}, for Column: ${nameWithPath}`);
    }

    // A DECIMAL with a typeLength is stored as FIXED_LEN_BYTE_ARRAY, so 0 would leave it no bytes
    if (opts.type === 'DECIMAL' && opts.typeLength === 0) {
      fieldErrors.push(
        `invalid schema for type: DECIMAL, for Column: ${nameWithPath}, typeLength must be greater than 0`
      );
    }

    if (opts.type === 'FIXED_LEN_BYTE_ARRAY' && !opts.typeLength) {
      fieldErrors.push(`invalid schema for type: ${opts.type}, for Column: ${nameWithPath}, typeLength is required`);
    }

    // A TIME logical type picks the primitive type itself, so the declared type has to agree with it.
    // This used to override the declared type silently (INT64 + TIME(MILLIS) was written as INT32).
    if (opts.logicalType?.TIME && opts.type !== typeDef.primitiveType && opts.type !== typeDef.originalType) {
      fieldErrors.push(`invalid logical type TIME for Column: ${nameWithPath}, does not match type ${opts.type}`);
    }

    if (typeDef.originalType === 'DECIMAL' || opts.logicalType?.DECIMAL) {
      // Default scale to 0 per https://github.com/apache/parquet-format/blob/master/LogicalTypes.md#decimal
      if (typeof opts.scale === 'undefined') opts.scale = 0;
      fieldErrors = fieldErrors.concat(errorsForDecimalOpts('DECIMAL', typeDef.primitiveType, opts, nameWithPath));
      // With a DECIMAL logical type, errorsForLogicalType checks this
      if (
        !opts.logicalType?.DECIMAL &&
        opts.precision !== undefined &&
        opts.precision > maxDecimalPrecision(typeDef.primitiveType, opts.typeLength)
      ) {
        fieldErrors.push(
          `invalid schema for type: DECIMAL, for Column: ${nameWithPath}, precision ${opts.precision} is too large for primitive type ${typeDef.primitiveType}`
        );
      }
    }

    /* add to schema */
    fieldList[name] = {
      name: name,
      primitiveType: typeDef.primitiveType,
      // A plain ENUM field keeps the UTF8 converted type it has always had; with the ENUM logical type the two
      // must agree, so it gets the ENUM converted type
      originalType: opts.type === 'ENUM' && opts.logicalType?.ENUM ? 'ENUM' : typeDef.originalType,
      logicalType: opts.logicalType,
      path: path.concat([name]),
      repetitionType: repetitionType,
      encoding: opts.encoding,
      // Readers order FLOAT16 numerically, but min and max would be compared as bytes. GEOMETRY and GEOGRAPHY have
      // no sort order, as has INTERVAL, so LogicalTypes.md says "no min/max statistics should be saved".
      statistics:
        opts.type === 'INTERVAL' ||
        opts.logicalType?.FLOAT16 ||
        opts.logicalType?.GEOMETRY ||
        opts.logicalType?.GEOGRAPHY
          ? false
          : opts.statistics,
      compression: opts.compression,
      precision: opts.precision,
      scale: opts.scale,
      typeLength: opts.typeLength || typeDef.typeLength,
      rLevelMax: rLevelMax,
      dLevelMax: dLevelMax,
    };

    if (opts.logicalType) {
      fieldErrors = fieldErrors.concat(
        errorsForLogicalType(opts.logicalType, fieldList[name], opts.type, nameWithPath)
      );
    }
  }

  if (fieldErrors.length > 0) {
    throw fieldErrors.reduce((accumulator, currentVal) => accumulator + '\n' + currentVal);
  }

  return fieldList;
}

function listFields(fields: Record<string, ParquetField>) {
  let list: ParquetField[] = [];

  for (const k in fields) {
    list.push(fields[k]);

    const nestedFields = fields[k].fields;
    if (fields[k].isNested && isDefined(nestedFields)) {
      list = list.concat(listFields(nestedFields));
    }
  }

  return list;
}

function isDefined<T>(val: T | undefined): val is T {
  return val !== undefined;
}

function errorsForDecimalOpts(
  type: string,
  primitiveType: string | undefined,
  opts: FieldDefinition,
  columnName: string
): string[] {
  const fieldErrors = [];
  if (opts.precision === undefined || opts.precision < 1) {
    fieldErrors.push(
      `invalid schema for type: ${type}, for Column: ${columnName}, precision is required and must be be greater than 0`
    );
  } else if (!Number.isInteger(opts.precision)) {
    fieldErrors.push(`invalid schema for type: ${type}, for Column: ${columnName}, precision must be an integer`);
  } else if (primitiveType === 'INT64' && opts.precision > 18) {
    fieldErrors.push(
      `invalid schema for type: ${type} and primitive type: ${primitiveType} for Column: ${columnName}, can not handle precision over 18`
    );
  }
  if (typeof opts.scale === 'undefined' || opts.scale < 0) {
    fieldErrors.push(
      `invalid schema for type: ${type}, for Column: ${columnName}, scale is required to be 0 or greater`
    );
  } else if (!Number.isInteger(opts.scale)) {
    fieldErrors.push(`invalid schema for type: ${type}, for Column: ${columnName}, scale must be an integer`);
  } else if (opts.precision !== undefined && opts.scale > opts.precision) {
    fieldErrors.push(
      `invalid schema or precision for type: ${type}, for Column: ${columnName}, precision must be greater than or equal to scale`
    );
  }
  return fieldErrors;
}

const ALL_PRIMITIVE_TYPES: PrimitiveType[] = [
  'BOOLEAN',
  'INT32',
  'INT64',
  'INT96',
  'FLOAT',
  'DOUBLE',
  'BYTE_ARRAY',
  'FIXED_LEN_BYTE_ARRAY',
];

/**
 * Primitive types each logical type can annotate, following parquet-rs (schema/types.rs).
 * See https://github.com/apache/parquet-format/blob/master/LogicalTypes.md
 */
const PRIMITIVE_TYPES_BY_LOGICAL_TYPE: Record<string, (logicalType: LogicalType) => PrimitiveType[]> = {
  STRING: () => ['BYTE_ARRAY'],
  ENUM: () => ['BYTE_ARRAY'],
  JSON: () => ['BYTE_ARRAY'],
  BSON: () => ['BYTE_ARRAY'],
  GEOMETRY: () => ['BYTE_ARRAY'],
  GEOGRAPHY: () => ['BYTE_ARRAY'],
  UUID: () => ['FIXED_LEN_BYTE_ARRAY'],
  FLOAT16: () => ['FIXED_LEN_BYTE_ARRAY'],
  DATE: () => ['INT32'],
  TIME: (logicalType) => (logicalType.TIME?.unit.MILLIS ? ['INT32'] : ['INT64']),
  TIMESTAMP: () => ['INT64'],
  INTEGER: (logicalType) => (logicalType.INTEGER?.bitWidth === 64 ? ['INT64'] : ['INT32']),
  DECIMAL: () => ['INT32', 'INT64', 'FIXED_LEN_BYTE_ARRAY', 'BYTE_ARRAY'],
  UNKNOWN: () => ALL_PRIMITIVE_TYPES,
};

/** Logical types that annotate a group rather than a primitive field */
const GROUP_LOGICAL_TYPES = ['LIST', 'MAP', 'VARIANT'];

/** Logical types that need a FIXED_LEN_BYTE_ARRAY of a given length */
const TYPE_LENGTH_BY_LOGICAL_TYPE: Record<string, number> = { UUID: 16, FLOAT16: 2 };

const UNIT_ERROR = 'unit must be exactly one of MILLIS, MICROS or NANOS';

/** Units set on a TIME or TIMESTAMP logical type. The unit is a Thrift union, so exactly one is valid. */
function unitCount(unit: { MILLIS?: unknown; MICROS?: unknown; NANOS?: unknown } | null | undefined): number {
  return unit ? (['MILLIS', 'MICROS', 'NANOS'] as const).filter((key) => unit[key] != null).length : 0;
}

function errorsForLogicalType(
  logicalType: LogicalType,
  field: ParquetField,
  declaredType: string | undefined,
  columnName: string
): string[] {
  let normalized: LogicalType;
  try {
    normalized = new LogicalType(logicalType);
  } catch (e) {
    return [`invalid logical type for Column: ${columnName}, ${(e as Error).message}`];
  }
  const names = Object.entries(normalized)
    .filter(([, value]) => value !== null)
    .map(([key]) => key);
  if (names.length !== 1) {
    return [`invalid logical type for Column: ${columnName}, exactly one logical type must be set`];
  }

  const name = names[0];
  const prefix = `invalid logical type ${name} for Column: ${columnName}`;
  const errors: string[] = [];

  // Readers reject a converted type that differs from the one the logical type implies
  if (field.originalType && field.originalType !== parquet_types.originalTypeFromLogicalType(normalized)) {
    const writtenAs = declaredType === field.originalType ? '' : ` (written with converted type ${field.originalType})`;
    errors.push(`${prefix}, does not match type ${declaredType}${writtenAs}`);
  }

  if (field.isNested) {
    if (!GROUP_LOGICAL_TYPES.includes(name)) {
      errors.push(`${prefix}, can not annotate a group`);
    }
    const structureError = errorForGroupStructure(name, field);
    if (structureError) errors.push(`${prefix}, ${structureError}`);
    return errors;
  }

  const primitiveTypes = PRIMITIVE_TYPES_BY_LOGICAL_TYPE[name]?.(normalized) ?? [];
  if (name === 'TIMESTAMP' && field.primitiveType === 'FIXED_LEN_BYTE_ARRAY') {
    // LogicalTypes.md allows a 96-bit FIXED_LEN_BYTE_ARRAY(12), but parquetjs can't write or order those values
    errors.push(`${prefix}, on primitive type FIXED_LEN_BYTE_ARRAY is not supported yet, use INT64`);
  } else if (!field.primitiveType || !primitiveTypes.includes(field.primitiveType)) {
    errors.push(`${prefix}, can not annotate primitive type ${field.primitiveType}`);
  }

  // A required column would need a value in every row, but UNKNOWN takes only nulls
  if (name === 'UNKNOWN' && field.repetitionType === 'REQUIRED') {
    errors.push(`${prefix}, the column is always null, so the field can not be required`);
  }

  const typeLength = TYPE_LENGTH_BY_LOGICAL_TYPE[name];
  // A missing typeLength is already reported for the field
  if (typeLength && field.typeLength && field.typeLength !== typeLength) {
    errors.push(`${prefix}, requires typeLength ${typeLength}`);
  }

  const timeOrTimestamp = normalized.TIME ?? normalized.TIMESTAMP;
  if (timeOrTimestamp && unitCount(timeOrTimestamp.unit) !== 1) {
    errors.push(`${prefix}, ${UNIT_ERROR}`);
  }

  if (normalized.INTEGER && ![8, 16, 32, 64].includes(normalized.INTEGER.bitWidth)) {
    errors.push(`${prefix}, bitWidth must be 8, 16, 32 or 64`);
  }

  const decimal = normalized.DECIMAL;
  if (decimal && (decimal.precision !== field.precision || decimal.scale !== field.scale)) {
    errors.push(
      `${prefix}, precision ${decimal.precision} and scale ${decimal.scale} must match the field's precision ${field.precision} and scale ${field.scale}`
    );
  }
  // errorsForDecimalOpts already rejects a precision over 18 on INT64
  if (
    decimal &&
    field.primitiveType !== 'INT64' &&
    decimal.precision > maxDecimalPrecision(field.primitiveType, field.typeLength)
  ) {
    errors.push(`${prefix}, precision ${decimal.precision} is too large for primitive type ${field.primitiveType}`);
  }

  return errors;
}

/**
 * The structure LogicalTypes.md requires below a LIST, MAP or VARIANT group:
 * - LIST: `<required|optional> group (LIST) { repeated group list { <required|optional> element } }`
 * - MAP: `<required|optional> group (MAP) { repeated group key_value { required key; <required|optional> value } }`,
 *   where value may be left out
 * - VARIANT: `group (VARIANT) { required binary metadata; required binary value }`; value may be optional only
 *   next to a shredded typed_value field
 */
function errorForGroupStructure(name: string, field: ParquetField): string | undefined {
  const children = Object.values(field.fields ?? {});

  if (name === 'VARIANT') {
    const { metadata, value, typed_value } = field.fields ?? {};
    // Plain binary: the metadata and value components are Variant-encoded bytes, not strings or JSON
    const isPlainBinary = (child?: ParquetField) =>
      child?.primitiveType === 'BYTE_ARRAY' && !child.originalType && !child.logicalType;
    if (!isPlainBinary(metadata) || metadata.repetitionType !== 'REQUIRED') {
      return 'must contain a required BYTE_ARRAY field named metadata';
    }
    // A shredded Variant (VariantShredding.md) has an optional value next to an optional typed_value
    const valueRepetition = typed_value ? 'OPTIONAL' : 'REQUIRED';
    if (!isPlainBinary(value) || value.repetitionType !== valueRepetition) {
      return 'must contain a BYTE_ARRAY field named value, required unless the group also has a typed_value field, then optional';
    }
    if (typed_value && typed_value.repetitionType !== 'OPTIONAL') {
      return 'the typed_value field must be optional';
    }
    return undefined;
  }

  if (name !== 'LIST' && name !== 'MAP') return undefined;
  if (field.repetitionType === 'REPEATED') {
    return 'must be required or optional, not repeated';
  }
  const middleName = name === 'LIST' ? 'list' : 'key_value';
  const middle = children[0];
  if (children.length !== 1 || middle.name !== middleName || middle.repetitionType !== 'REPEATED' || !middle.isNested) {
    return `must contain a single repeated group named ${middleName}`;
  }

  const fields = Object.values(middle.fields ?? {});
  if (name === 'LIST') {
    if (fields.length !== 1 || fields[0].name !== 'element' || fields[0].repetitionType === 'REPEATED') {
      return 'the list group must contain a single required or optional field named element';
    }
    return undefined;
  }
  const [key, value] = fields;
  if (key?.name !== 'key' || key.repetitionType !== 'REQUIRED') {
    return 'the key_value group must contain a required field named key, as its first field';
  }
  if (fields.length > 2 || (value && (value.name !== 'value' || value.repetitionType === 'REPEATED'))) {
    return 'the key_value group may only contain a required or optional field named value after key';
  }
  return undefined;
}

/** Largest DECIMAL precision a primitive type can hold, following parquet-rs */
function maxDecimalPrecision(primitiveType: string | undefined, typeLength: number | undefined): number {
  switch (primitiveType) {
    case 'INT32':
      return 9;
    case 'INT64':
      return 18;
    case 'FIXED_LEN_BYTE_ARRAY':
      // log10(2^(8n-1) - 1), computed from the exponent so that wide fields don't overflow to Infinity
      // A missing typeLength is already reported for the field
      return typeLength ? Math.floor((8 * typeLength - 1) * Math.log10(2)) : Infinity;
    default:
      return Infinity;
  }
}
