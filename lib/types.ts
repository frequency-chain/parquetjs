'use strict';
// Thanks to https://github.com/kbajalc/parquets for some of the code.
import { PrimitiveType, OriginalType, ParquetType, FieldDefinition, ParquetField } from './declare';
import { Options } from './codec/types';
import type { LogicalType } from '../gen-nodejs/parquet_types';
import type { Document as BsonDocument } from 'bson';
// BSON uses top level awaits, so use require for now
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bsonSerialize = require('bson').serialize;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bsonDeserialize = require('bson').deserialize;

interface ParquetTypeDataObject {
  primitiveType?: PrimitiveType;
  toPrimitive: (x: any) => any;
  fromPrimitive?: (x: any) => any;
  originalType?: OriginalType;
  typeLength?: number;
}

interface INTERVAL {
  months: number;
  days: number;
  milliseconds: number;
}

interface TIME {
  value: string | bigint | number;
  unit: 'MILLIS' | 'MICROS' | 'NANOS';
  isAdjustedToUTC: boolean;
}

export function getParquetTypeDataObject(
  type: ParquetType,
  field?: ParquetField | Options | FieldDefinition
): ParquetTypeDataObject {
  if (type === 'DECIMAL') {
    if (field?.typeLength != null) {
      return {
        primitiveType: 'FIXED_LEN_BYTE_ARRAY',
        originalType: 'DECIMAL',
        typeLength: field.typeLength,
        toPrimitive: toPrimitive_FIXED_LEN_BYTE_ARRAY_DECIMAL,
      };
    } else if (field?.precision != null && field.precision > 18) {
      return {
        primitiveType: 'BYTE_ARRAY',
        originalType: 'DECIMAL',
        toPrimitive: toPrimitive_BYTE_ARRAY_DECIMAL,
      };
    } else {
      return {
        primitiveType: 'INT64',
        originalType: 'DECIMAL',
        toPrimitive: toPrimitive_INT64,
      };
    }
  } else if (field?.logicalType?.TIME) {
    const unit = field.logicalType.TIME.unit;
    if (!unit.MILLIS && !unit.MICROS && !unit.NANOS) {
      throw new Error('TIME type must have a valid unit (MILLIS, MICROS, NANOS).');
    }
    return {
      originalType: originalTypeFromLogicalType(field.logicalType),
      primitiveType: unit.MILLIS ? 'INT32' : 'INT64',
      toPrimitive: toPrimitive_TIME,
    };
  } else {
    return PARQUET_LOGICAL_TYPE_DATA[type];
  }
}

/** Whether a field holds unsigned integers, which are ordered as unsigned rather than signed */
export function isUnsignedInteger(field: ParquetField | Options): boolean {
  if (field.originalType) return field.originalType.startsWith('UINT_');
  return field.logicalType?.INTEGER?.isSigned === false;
}

/** Bit width of an unsigned 32/64-bit INTEGER logical type, whose upper half doesn't fit the signed primitive type */
function unsignedBitWidth(field: ParquetField | Options): 32 | 64 | undefined {
  const integer = field.logicalType?.INTEGER;
  if (field.originalType || !integer || integer.isSigned) return undefined;
  return integer.bitWidth === 32 || integer.bitWidth === 64 ? integer.bitWidth : undefined;
}

/** The signed number a DECIMAL stores in BYTE_ARRAY or FIXED_LEN_BYTE_ARRAY: big-endian two's complement */
export function decimalFromBytes(bytes: Uint8Array): bigint {
  if (bytes.length === 0) return 0n;
  return BigInt.asIntN(bytes.length * 8, BigInt('0x' + Buffer.from(bytes).toString('hex')));
}

/** A DECIMAL on BYTE_ARRAY or FIXED_LEN_BYTE_ARRAY takes the unscaled value as bytes, which must fit the precision */
function checkDecimalBytes(precision: number, scale: number, typeLength: number | undefined, value: unknown) {
  const label = `DECIMAL(${precision}, ${scale})`;
  if (!isUint8Array(value)) {
    throw new Error(`invalid value for ${label}: ${value}, expected the unscaled value as big-endian bytes`);
  }
  const bytes = Buffer.from(value);
  if (typeLength !== undefined) checkFixedLength(label, typeLength, bytes);
  const unscaled = decimalFromBytes(bytes);
  // The digit count avoids computing 10n ** precision, which is unbounded on BYTE_ARRAY
  const digits = (unscaled < 0n ? -unscaled : unscaled).toString().length;
  if (digits > precision) {
    throw new Error(
      `invalid value for ${label}: ${bytes.toString('hex')} (${unscaled}), has more than ${precision} digits`
    );
  }
}

function checkFixedLength(label: string, typeLength: number, value: unknown) {
  if (!isUint8Array(value) || value.length !== typeLength) {
    throw new Error(`invalid value for ${label}: ${value}, expected ${typeLength} bytes`);
  }
}

/** A TIME takes { value, unit, isAdjustedToUTC }, with the unit of the field */
function checkTimeValue(unit: string, value: unknown) {
  const time = value as { value?: unknown; unit?: unknown; isAdjustedToUTC?: unknown } | null;
  if (
    typeof time !== 'object' ||
    time === null ||
    time.unit !== unit ||
    typeof time.isAdjustedToUTC !== 'boolean' ||
    toInteger(time.value) === undefined
  ) {
    throw new Error(
      `invalid value for TIME(${unit}): ${JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? `${v}n` : v))}, ` +
        `expected { value: <integer>, unit: '${unit}', isAdjustedToUTC: <boolean> }`
    );
  }
}

/** An integer given as a bigint, an integral number or an integer string; undefined for anything else */
function toInteger(value: unknown): bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return Number.isInteger(value) ? BigInt(value) : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    try {
      return BigInt(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * A field typed by a logical type but not by a field type takes its values as the primitive type stores them.
 * On INT32/INT64 that is an integer (days, milliseconds, an unscaled decimal, ...), so a Date or 1.5 is rejected,
 * and the integer must fit the logical type: "Implementations must not write values that are larger than the
 * annotation allows" (LogicalTypes.md). Returns the value to compare for statistics, as a number for INT32 and a
 * bigint for INT64: unsigned values as unsigned, which is their sort order.
 * TIME takes { value, unit, isAdjustedToUTC } objects (see createTimeField). UNKNOWN takes no
 * values at all. A DECIMAL on BYTE_ARRAY or FIXED_LEN_BYTE_ARRAY takes bytes, checked against the precision, also
 * with `type: 'DECIMAL'`.
 */
export function checkLogicalTypeValue(field: ParquetField, value: unknown): unknown {
  const logicalType = field.logicalType;
  // DECIMAL bytes, with the field type or only the logical type: both annotate the precision
  if (
    (logicalType?.DECIMAL || field.originalType === 'DECIMAL') &&
    (field.primitiveType === 'BYTE_ARRAY' || field.primitiveType === 'FIXED_LEN_BYTE_ARRAY')
  ) {
    checkDecimalBytes(
      field.precision!,
      field.scale ?? 0,
      field.primitiveType === 'FIXED_LEN_BYTE_ARRAY' ? field.typeLength : undefined,
      value
    );
    return value;
  }
  if (logicalType?.TIME) {
    const unit = (['MILLIS', 'MICROS', 'NANOS'] as const).find((key) => logicalType.TIME!.unit[key]);
    if (unit) checkTimeValue(unit, value);
    return value;
  }
  if (field.primitiveType === 'FIXED_LEN_BYTE_ARRAY' && (logicalType?.UUID || logicalType?.FLOAT16)) {
    checkFixedLength(logicalType.UUID ? 'UUID' : 'FLOAT16', logicalType.UUID ? 16 : 2, value);
    return value;
  }
  if (!logicalType || field.originalType) return value;
  if (logicalType.UNKNOWN) {
    // "The UNKNOWN type can be used to annotate a column that is always null"
    throw new Error(`invalid value for UNKNOWN: ${value}, the column is always null`);
  }
  if (field.primitiveType !== 'INT32' && field.primitiveType !== 'INT64') return value;

  const { INTEGER, DECIMAL } = logicalType;
  const primitiveBits = field.primitiveType === 'INT32' ? 32 : 64;
  let label = Object.keys(logicalType).find((key) => logicalType[key as keyof LogicalType] != null) ?? '';
  let min = -(2n ** BigInt(primitiveBits - 1));
  let max = 2n ** BigInt(primitiveBits - 1) - 1n;
  if (INTEGER) {
    const bitWidth = BigInt(INTEGER.bitWidth);
    label = `${INTEGER.isSigned ? 'INT' : 'UINT'}${INTEGER.bitWidth}`;
    if (INTEGER.isSigned) {
      min = -(2n ** (bitWidth - 1n));
      max = 2n ** (bitWidth - 1n) - 1n;
    } else {
      // Unsigned 32/64-bit values also accept the signed value with the same bits, how ParquetReader reads them
      min = bitWidth >= 32n ? -(2n ** (bitWidth - 1n)) : 0n;
      max = 2n ** bitWidth - 1n;
    }
  } else if (DECIMAL) {
    label = `DECIMAL(${DECIMAL.precision}, ${DECIMAL.scale})`;
    max = 10n ** BigInt(DECIMAL.precision) - 1n;
    min = -max;
  }

  const integer = toInteger(value);
  if (integer === undefined) {
    throw new Error(`invalid value for ${label}: ${value}, expected ${DECIMAL ? 'an unscaled integer' : 'an integer'}`);
  }
  if (integer < min || integer > max) {
    const detail = DECIMAL ? `, has more than ${DECIMAL.precision} digits` : '';
    throw new Error(`invalid value for ${label}: ${value}${detail}`);
  }
  const ordered = INTEGER && !INTEGER.isSigned ? BigInt.asUintN(INTEGER.bitWidth, integer) : integer;
  // A number that keeps its value stays a number, as codecs such as RLE only take numbers on INT64 too
  if (typeof value === 'number' && BigInt(value) === ordered) return value;
  return primitiveBits === 32 ? Number(ordered) : ordered;
}

/** The value as the primitive type stores it: unsigned 32/64-bit values as the signed value with the same bits */
export function toStoredLogicalTypeValue(field: ParquetField | Options, value: unknown): unknown {
  const bitWidth = unsignedBitWidth(field);
  if (!bitWidth) return value;
  // A number below the signed maximum has the same bits as signed and unsigned, so it can stay a number
  if (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= (bitWidth === 32 ? 2 ** 31 - 1 : Number.MAX_SAFE_INTEGER)
  ) {
    return value;
  }
  const signed = BigInt.asIntN(bitWidth, BigInt(value as bigint | number | string));
  return bitWidth === 32 ? Number(signed) : signed;
}

/**
 * Legacy converted type matching a logical type, for readers that predate logical types.
 * See https://github.com/apache/parquet-format/blob/master/LogicalTypes.md
 */
export function originalTypeFromLogicalType(logicalType: LogicalType): OriginalType | undefined {
  if (logicalType.STRING) return 'UTF8';
  if (logicalType.MAP) return 'MAP';
  if (logicalType.LIST) return 'LIST';
  if (logicalType.ENUM) return 'ENUM';
  if (logicalType.DECIMAL) return 'DECIMAL';
  if (logicalType.DATE) return 'DATE';
  if (logicalType.JSON) return 'JSON';
  if (logicalType.BSON) return 'BSON';
  if (logicalType.TIME) {
    if (logicalType.TIME.unit?.MILLIS) return 'TIME_MILLIS';
    if (logicalType.TIME.unit?.MICROS) return 'TIME_MICROS';
  }
  // Also used for isAdjustedToUTC=false, as LogicalTypes.md asks for older readers
  if (logicalType.TIMESTAMP) {
    if (logicalType.TIMESTAMP.unit?.MILLIS) return 'TIMESTAMP_MILLIS';
    if (logicalType.TIMESTAMP.unit?.MICROS) return 'TIMESTAMP_MICROS';
  }
  if (logicalType.INTEGER && [8, 16, 32, 64].includes(logicalType.INTEGER.bitWidth)) {
    const { bitWidth, isSigned } = logicalType.INTEGER;
    return `${isSigned ? 'INT' : 'UINT'}_${bitWidth}` as OriginalType;
  }
  return undefined;
}

const PARQUET_LOGICAL_TYPES = new Set<string>([
  'BOOLEAN',
  'INT32',
  'INT64',
  'INT96',
  'FLOAT',
  'DOUBLE',
  'BYTE_ARRAY',
  'FIXED_LEN_BYTE_ARRAY',
  'UTF8',
  'ENUM',
  'TIME_MILLIS',
  'TIME_MICROS',
  'DATE',
  'TIMESTAMP_MILLIS',
  'TIMESTAMP_MICROS',
  'UINT_8',
  'UINT_16',
  'UINT_32',
  'UINT_64',
  'INT_8',
  'INT_16',
  'INT_32',
  'INT_64',
  'DECIMAL',
  'JSON',
  'BSON',
  'INTERVAL',
  'MAP',
  'LIST',
] satisfies ParquetType[]);

const PARQUET_LOGICAL_TYPE_DATA: Record<string, ParquetTypeDataObject> = {
  BOOLEAN: {
    primitiveType: 'BOOLEAN',
    toPrimitive: toPrimitive_BOOLEAN,
    fromPrimitive: fromPrimitive_BOOLEAN,
  },
  INT32: {
    primitiveType: 'INT32',
    toPrimitive: toPrimitive_INT32,
  },
  INT64: {
    primitiveType: 'INT64',
    toPrimitive: toPrimitive_INT64,
  },
  INT96: {
    primitiveType: 'INT96',
    toPrimitive: toPrimitive_INT96,
  },
  FLOAT: {
    primitiveType: 'FLOAT',
    toPrimitive: toPrimitive_FLOAT,
  },
  DOUBLE: {
    primitiveType: 'DOUBLE',
    toPrimitive: toPrimitive_DOUBLE,
  },
  BYTE_ARRAY: {
    primitiveType: 'BYTE_ARRAY',
    toPrimitive: toPrimitive_BYTE_ARRAY,
  },
  FIXED_LEN_BYTE_ARRAY: {
    primitiveType: 'FIXED_LEN_BYTE_ARRAY',
    toPrimitive: toPrimitive_BYTE_ARRAY,
  },
  UTF8: {
    primitiveType: 'BYTE_ARRAY',
    originalType: 'UTF8',
    toPrimitive: toPrimitive_UTF8,
    fromPrimitive: fromPrimitive_UTF8,
  },
  ENUM: {
    primitiveType: 'BYTE_ARRAY',
    originalType: 'UTF8',
    toPrimitive: toPrimitive_UTF8,
    fromPrimitive: fromPrimitive_UTF8,
  },
  TIME_MILLIS: {
    primitiveType: 'INT32',
    originalType: 'TIME_MILLIS',
    toPrimitive: toPrimitive_TIME_MILLIS,
  },
  TIME_MICROS: {
    primitiveType: 'INT64',
    originalType: 'TIME_MICROS',
    toPrimitive: toPrimitive_TIME_MICROS,
  },
  DATE: {
    primitiveType: 'INT32',
    originalType: 'DATE',
    toPrimitive: toPrimitive_DATE,
    fromPrimitive: fromPrimitive_DATE,
  },
  TIMESTAMP_MILLIS: {
    primitiveType: 'INT64',
    originalType: 'TIMESTAMP_MILLIS',
    toPrimitive: toPrimitive_TIMESTAMP_MILLIS,
    fromPrimitive: fromPrimitive_TIMESTAMP_MILLIS,
  },
  TIMESTAMP_MICROS: {
    primitiveType: 'INT64',
    originalType: 'TIMESTAMP_MICROS',
    toPrimitive: toPrimitive_TIMESTAMP_MICROS,
    fromPrimitive: fromPrimitive_TIMESTAMP_MICROS,
  },
  UINT_8: {
    primitiveType: 'INT32',
    originalType: 'UINT_8',
    toPrimitive: toPrimitive_UINT8,
  },
  UINT_16: {
    primitiveType: 'INT32',
    originalType: 'UINT_16',
    toPrimitive: toPrimitive_UINT16,
  },
  UINT_32: {
    primitiveType: 'INT32',
    originalType: 'UINT_32',
    toPrimitive: toPrimitive_UINT32,
  },
  UINT_64: {
    primitiveType: 'INT64',
    originalType: 'UINT_64',
    toPrimitive: toPrimitive_UINT64,
  },
  INT_8: {
    primitiveType: 'INT32',
    originalType: 'INT_8',
    toPrimitive: toPrimitive_INT8,
  },
  INT_16: {
    primitiveType: 'INT32',
    originalType: 'INT_16',
    toPrimitive: toPrimitive_INT16,
  },
  INT_32: {
    primitiveType: 'INT32',
    originalType: 'INT_32',
    toPrimitive: toPrimitive_INT32,
  },
  INT_64: {
    primitiveType: 'INT64',
    originalType: 'INT_64',
    toPrimitive: toPrimitive_INT64,
  },
  JSON: {
    primitiveType: 'BYTE_ARRAY',
    originalType: 'JSON',
    toPrimitive: toPrimitive_JSON,
    fromPrimitive: fromPrimitive_JSON,
  },
  BSON: {
    primitiveType: 'BYTE_ARRAY',
    originalType: 'BSON',
    toPrimitive: toPrimitive_BSON,
    fromPrimitive: fromPrimitive_BSON,
  },
  INTERVAL: {
    primitiveType: 'FIXED_LEN_BYTE_ARRAY',
    originalType: 'INTERVAL',
    typeLength: 12,
    toPrimitive: toPrimitive_INTERVAL,
    fromPrimitive: fromPrimitive_INTERVAL,
  },
  MAP: {
    originalType: 'MAP',
    toPrimitive: toPrimitive_MAP,
  },
  LIST: {
    originalType: 'LIST',
    toPrimitive: toPrimitive_LIST,
  },
};

/**
 * Test if something is a valid Parquet Type
 * @param type the string of the type
 * @returns if type is a valid Parquet Type
 */
function isParquetType(type: string | undefined): type is ParquetType {
  return type !== undefined && PARQUET_LOGICAL_TYPES.has(type);
}

/**
 * Convert a value from it's native representation to the internal/underlying
 * primitive type
 */
export function toPrimitive(type: string | undefined, value: unknown, field?: ParquetField | Options) {
  if (!isParquetType(type)) {
    throw new Error('invalid type: ' + type || 'undefined');
  }
  return getParquetTypeDataObject(type, field).toPrimitive(value);
}

/**
 * Convert a value from it's internal/underlying primitive representation to
 * the native representation
 */
export function fromPrimitive(type: string | undefined, value: unknown, field?: ParquetField | Options) {
  if (!isParquetType(type)) {
    throw new Error('invalid type: ' + type || 'undefined');
  }

  const typeFromPrimitive = getParquetTypeDataObject(type, field).fromPrimitive;
  if (typeFromPrimitive !== undefined) {
    return typeFromPrimitive(value);
  } else {
    return value;
  }
}

function toPrimitive_BOOLEAN(value: boolean) {
  return !!value;
}

function fromPrimitive_BOOLEAN(value: boolean) {
  return !!value;
}

function toPrimitive_FLOAT(value: number | string) {
  if (typeof value === 'string') {
    const v = parseFloat(value);
    return v;
  } else if (typeof value === 'number') {
    return value;
  }
  throw new Error('invalid value for FLOAT: ' + value);
}

function toPrimitive_DOUBLE(value: number | string) {
  if (typeof value === 'string') {
    const v = parseFloat(value);
    return v;
  } else if (typeof value === 'number') {
    return value;
  }
  throw new Error('invalid value for DOUBLE: ' + value);
}

function toPrimitive_INT8(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(-0x80, 0x7f, v);

    return v;
  } catch {
    throw new Error('invalid value for INT8: ' + value);
  }
}

function toPrimitive_UINT8(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(0, 0xff, v);

    return v;
  } catch {
    throw new Error('invalid value for UINT8: ' + value);
  }
}

function toPrimitive_INT16(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(-0x8000, 0x7fff, v);

    return v;
  } catch {
    throw new Error('invalid value for INT16: ' + value);
  }
}

function toPrimitive_UINT16(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(0, 0xffff, v);

    return v;
  } catch {
    throw new Error('invalid value for UINT16: ' + value);
  }
}

function toPrimitive_INT32(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(-0x80000000, 0x7fffffff, v);

    return v;
  } catch {
    throw new Error('invalid value for INT32: ' + value);
  }
}

function toPrimitive_UINT32(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(0, 0xffffffffffff, v);

    return v;
  } catch {
    throw new Error('invalid value for UINT32: ' + value);
  }
}

const MIN_64 = BigInt('0x8000000000000000') * -1n;
const MAX_64 = BigInt('0x7fffffffffffffff');

function toPrimitive_INT64(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(MIN_64, MAX_64, v);

    return v;
  } catch {
    throw new Error('invalid value for INT64: ' + value);
  }
}

const MAX_U64 = BigInt('0xffffffffffffffff');

function toPrimitive_UINT64(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(0, MAX_U64, v);

    return v;
  } catch {
    throw new Error('invalid value for UINT64: ' + value);
  }
}

const MIN_96 = BigInt('0x800000000000000000000000') * -1n;
const MAX_96 = BigInt('0x7fffffffffffffffffffffff');

function toPrimitive_INT96(value: number | bigint | string) {
  try {
    let v = value;
    if (typeof v === 'string') v = BigInt(value);
    checkValidValue(MIN_96, MAX_96, v);

    return v;
  } catch {
    throw new Error('invalid value for INT96: ' + value);
  }
}

function toPrimitive_FIXED_LEN_BYTE_ARRAY_DECIMAL(value: number[]) {
  return Buffer.from(value);
}

function toPrimitive_BYTE_ARRAY_DECIMAL(value: number[]) {
  return Buffer.from(value);
}

function toPrimitive_MAP(value: any) {
  return value;
}

function toPrimitive_LIST(value: any) {
  return value;
}

function toPrimitive_BYTE_ARRAY(value: number[]) {
  return Buffer.from(value);
}

function toPrimitive_UTF8(value: string) {
  return Buffer.from(value, 'utf8');
}

function fromPrimitive_UTF8(value: string) {
  return value !== undefined && value !== null ? value.toString() : value;
}

function toPrimitive_JSON(value: object) {
  return Buffer.from(JSON.stringify(value));
}

function fromPrimitive_JSON(value: string) {
  return JSON.parse(value);
}

function toPrimitive_BSON(value: BsonDocument) {
  return Buffer.from(bsonSerialize(value));
}

function fromPrimitive_BSON(value: Buffer) {
  return bsonDeserialize(value);
}

function toNumberInternal(typeName: string, value: string | number): number {
  let numberValue = 0;
  switch (typeof value) {
    case 'string':
      numberValue = parseInt(value, 10);
      break;
    case 'number':
      numberValue = value;
      break;
    default:
      throw new Error(`${typeName} has an invalid type: ${typeof value}`);
  }
  // Year 2255 bug. Should eventually switch to bigint
  if (numberValue < 0 || numberValue >= Number.MAX_SAFE_INTEGER) {
    throw new Error(`${typeName} value is out of bounds: ${numberValue}`);
  }
  return numberValue;
}

function toPrimitive_TIME_MILLIS(value: string | number) {
  return toNumberInternal('TIME_MILLIS', value);
}

function toPrimitive_TIME_MICROS(value: string | number | bigint) {
  const v = BigInt(value);
  if (v < 0n) {
    throw new Error('TIME_MICROS value is out of bounds: ' + value);
  }
  return v;
}

const kMillisPerDay = 86400000;

function toPrimitive_DATE(value: string | Date | number) {
  /* convert from date */
  if (value instanceof Date) {
    return value.getTime() / kMillisPerDay;
  }
  return toNumberInternal('DATE', value);
}

function fromPrimitive_DATE(value: number) {
  return new Date(+value * kMillisPerDay);
}

function toPrimitive_TIMESTAMP_MILLIS(value: string | Date | number) {
  /* convert from date */
  if (value instanceof Date) {
    return value.getTime();
  }
  return toNumberInternal('TIMESTAMP_MILLIS', value);
}

function fromPrimitive_TIMESTAMP_MILLIS(value: number | string | bigint) {
  return new Date(Number(value));
}

function toPrimitive_TIMESTAMP_MICROS(value: Date | string | number | bigint) {
  /* convert from date */
  if (value instanceof Date) {
    return BigInt(value.getTime()) * 1000n;
  }

  /* convert from integer */
  try {
    // Will throw if NaN
    const v = BigInt(value);
    if (v < 0n) {
      throw new Error('out of bounds');
    }

    return v;
  } catch (_e) {
    throw new Error('TIMESTAMP_MICROS value is out of bounds: ' + value);
  }
}

function fromPrimitive_TIMESTAMP_MICROS(value: number | bigint) {
  if (typeof value === 'bigint') return new Date(Number(value / 1000n));
  return new Date(value / 1000);
}

function toPrimitive_INTERVAL(value: INTERVAL) {
  if (!value.months || !value.days || !value.milliseconds) {
    throw new Error('value for INTERVAL must be object { months: ..., days: ..., milliseconds: ... }');
  }

  const buf = Buffer.alloc(12);
  buf.writeUInt32LE(value.months, 0);
  buf.writeUInt32LE(value.days, 4);
  buf.writeUInt32LE(value.milliseconds, 8);
  return buf;
}

function fromPrimitive_INTERVAL(value: string) {
  const buf = Buffer.from(value);
  const months = buf.readUInt32LE(0);
  const days = buf.readUInt32LE(4);
  const millis = buf.readUInt32LE(8);

  return { months: months, days: days, milliseconds: millis };
}

function checkValidValue(lowerRange: number | bigint, upperRange: number | bigint, v: number | bigint) {
  if (v < lowerRange || v > upperRange) {
    throw new Error('invalid value');
  }
}

function toPrimitive_TIME(time: TIME): bigint | number {
  const { value, unit, isAdjustedToUTC } = time;

  const timeValue = typeof value === 'string' ? BigInt(value) : BigInt(value);

  if (isAdjustedToUTC) {
    return unit === 'MILLIS' ? Number(timeValue) : timeValue;
  } else {
    switch (unit) {
      case 'MILLIS':
        return Number(adjustToLocalTimestamp(timeValue, { MILLIS: true }));
      case 'MICROS':
        return adjustToLocalTimestamp(timeValue, { MICROS: true });
      case 'NANOS':
        return adjustToLocalTimestamp(timeValue, { NANOS: true });
      default:
        throw new Error(`Unsupported time unit: ${unit}`);
    }
  }
}

function adjustToLocalTimestamp(
  timestamp: bigint,
  unit: { MILLIS?: boolean; MICROS?: boolean; NANOS?: boolean }
): bigint {
  const localOffset = BigInt(new Date().getTimezoneOffset()) * 60n * 1000n; // Offset in milliseconds

  if (unit.MILLIS) {
    return timestamp - localOffset;
  } else if (unit.MICROS) {
    return timestamp - localOffset * 1000n;
  } else if (unit.NANOS) {
    return timestamp - localOffset * 1000000n;
  }

  throw new Error('Unsupported time unit');
}

export function isUint8Array(x: unknown): x is Uint8Array {
  return x instanceof Uint8Array;
}
