import { assert, expect } from 'chai';
import fs from 'fs';
import { ParquetSchema, ParquetWriter, ParquetReader, ParquetFieldBuilder } from '../parquet';
import {
  ConvertedType,
  DateType,
  DecimalType,
  EnumType,
  FileMetaData,
  Float16Type,
  IntType,
  JsonType,
  ListType,
  LogicalType,
  MapType,
  MicroSeconds,
  MilliSeconds,
  NanoSeconds,
  SchemaElement,
  ColumnChunk,
  StringType,
  TimestampType,
  TimeType,
  TimeUnit,
  UUIDType,
} from '../gen-nodejs/parquet_types';
import { FieldDefinition, ParquetRecord } from '../lib/declare';
import * as parquet_util from '../lib/util';

const MILLIS = new TimeUnit({ MILLIS: new MilliSeconds() });
const MICROS = new TimeUnit({ MICROS: new MicroSeconds() });
const NANOS = new TimeUnit({ NANOS: new NanoSeconds() });

const timestamp = (isAdjustedToUTC: boolean, unit: TimeUnit) =>
  new LogicalType({ TIMESTAMP: new TimestampType({ isAdjustedToUTC, unit }) });

describe('Logical types in the file footer', function () {
  let footer: SchemaElement[];
  let chunks: ColumnChunk[];
  let row: ParquetRecord;

  const column = (name: string) => {
    const element = footer.find((e) => e.name === name);
    expect(element, `footer element ${name}`).to.exist;
    return element!;
  };

  const chunk = (name: string) => {
    const metadata = chunks.find((c) => c.meta_data?.path_in_schema.join('.') === name)?.meta_data;
    expect(metadata, `column chunk ${name}`).to.exist;
    return metadata!;
  };

  before(async function () {
    const schema = new ParquetSchema({
      ts_millis_utc: { type: 'INT64', logicalType: timestamp(true, MILLIS) },
      ts_millis_local: { type: 'INT64', logicalType: timestamp(false, MILLIS) },
      ts_micros_utc: { type: 'INT64', logicalType: timestamp(true, MICROS) },
      ts_micros_local: { type: 'INT64', logicalType: timestamp(false, MICROS) },
      ts_nanos_utc: { type: 'INT64', logicalType: timestamp(true, NANOS) },
      time_micros: ParquetFieldBuilder.createTimeField(new TimeType({ isAdjustedToUTC: true, unit: MICROS }), false),
      date: { type: 'INT32', logicalType: new LogicalType({ DATE: new DateType() }) },
      string: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ STRING: new StringType() }) },
      int8: { type: 'INT32', logicalType: new LogicalType({ INTEGER: new IntType({ bitWidth: 8, isSigned: true }) }) },
      uint64: {
        type: 'INT64',
        logicalType: new LogicalType({ INTEGER: new IntType({ bitWidth: 64, isSigned: false }) }),
      },
      decimal: {
        type: 'INT64',
        logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 10, scale: 2 }) }),
      },
      enum: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ ENUM: new EnumType() }) },
      enum_type_and_logical_type: { type: 'ENUM', logicalType: new LogicalType({ ENUM: new EnumType() }) },
      uuid: { type: 'FIXED_LEN_BYTE_ARRAY', typeLength: 16, logicalType: new LogicalType({ UUID: new UUIDType() }) },
      float16: {
        type: 'FIXED_LEN_BYTE_ARRAY',
        typeLength: 2,
        logicalType: new LogicalType({ FLOAT16: new Float16Type() }),
      },
      ts_type_and_logical_type: { type: 'TIMESTAMP_MICROS', logicalType: timestamp(false, MICROS) },
      plain_object: {
        type: 'INT64',
        logicalType: { TIMESTAMP: { isAdjustedToUTC: true, unit: { MICROS: {} } } },
      },
      list: {
        optional: true,
        logicalType: new LogicalType({ LIST: new ListType() }),
        fields: {
          list: {
            repeated: true,
            fields: { element: { type: 'INT32' } },
          },
        },
      },
      map: {
        logicalType: new LogicalType({ MAP: new MapType() }),
        fields: {
          key_value: {
            repeated: true,
            fields: { key: { type: 'UTF8' }, value: { type: 'INT32', optional: true } },
          },
        },
      },
      utf8_without_logical_type: { type: 'UTF8' },
      enum_without_logical_type: { type: 'ENUM' },
      int64_without_logical_type: { type: 'INT64' },
    });

    const filename = 'logical-types.parquet';
    const writer = await ParquetWriter.openFile(schema, filename);
    await writer.appendRow({
      ts_millis_utc: 1700000000000n,
      ts_millis_local: 1700000000000n,
      ts_micros_utc: 1700000000123456n,
      ts_micros_local: 1700000000000000n,
      ts_nanos_utc: 1700000000000000000n,
      time_micros: { value: 3723000000n, unit: 'MICROS', isAdjustedToUTC: true },
      date: 19675,
      string: 'hello',
      int8: -8,
      uint64: 64n,
      decimal: 12345n,
      enum: 'RED',
      enum_type_and_logical_type: 'GREEN',
      uuid: Buffer.alloc(16, 0xab),
      float16: Buffer.from([0x00, 0x3c]),
      ts_type_and_logical_type: new Date('2023-11-14T22:13:20.123Z'),
      plain_object: 1700000000000000n,
      list: { list: [{ element: 1 }, { element: 2 }] },
      map: { key_value: [{ key: 'a', value: 1 }] },
      utf8_without_logical_type: 'plain',
      enum_without_logical_type: 'BLUE',
      int64_without_logical_type: 1n,
    });
    await writer.close();

    const reader = await ParquetReader.openFile(filename);
    footer = reader.metadata!.schema;
    chunks = reader.metadata!.row_groups[0].columns;
    row = await reader.getCursor().next();
    await reader.close();
  });

  it('writes TIMESTAMP for both UTC and local, without a converted type', function () {
    const cases = [
      ['ts_millis_utc', true, 'MILLIS'],
      ['ts_millis_local', false, 'MILLIS'],
      ['ts_micros_utc', true, 'MICROS'],
      ['ts_micros_local', false, 'MICROS'],
      ['ts_nanos_utc', true, 'NANOS'],
    ] as const;
    for (const [name, isAdjustedToUTC, unit] of cases) {
      const element = column(name);
      expect(element.logicalType?.TIMESTAMP?.isAdjustedToUTC, name).to.equal(isAdjustedToUTC);
      expect(element.logicalType?.TIMESTAMP?.unit[unit], name).to.exist;
      expect(element.converted_type, name).to.equal(null);
    }
  });

  it('writes TIME alongside the TIME_MICROS converted type of its field type', function () {
    const element = column('time_micros');
    expect(element.logicalType?.TIME?.isAdjustedToUTC).to.equal(true);
    expect(element.logicalType?.TIME?.unit.MICROS).to.exist;
    expect(element.converted_type).to.equal(ConvertedType.TIME_MICROS);
  });

  it('writes DATE, STRING, ENUM, INTEGER, UUID and FLOAT16 without a converted type', function () {
    expect(column('date').logicalType?.DATE).to.exist;
    expect(column('string').logicalType?.STRING).to.exist;
    expect(column('enum').logicalType?.ENUM).to.exist;
    expect(column('int8').logicalType?.INTEGER).to.deep.include({ bitWidth: 8, isSigned: true });
    expect(column('uint64').logicalType?.INTEGER).to.deep.include({ bitWidth: 64, isSigned: false });
    expect(column('uuid').logicalType?.UUID).to.exist;
    expect(column('float16').logicalType?.FLOAT16).to.exist;
    for (const name of ['date', 'string', 'enum', 'int8', 'uint64', 'uuid', 'float16']) {
      expect(column(name).converted_type, name).to.equal(null);
    }
  });

  it('writes DECIMAL with precision and scale taken from the logical type', function () {
    const element = column('decimal');
    expect(element.logicalType?.DECIMAL).to.deep.include({ precision: 10, scale: 2 });
    expect(element.converted_type).to.equal(null);
    expect(element.precision).to.equal(10);
    expect(element.scale).to.equal(2);
  });

  it('keeps the converted type of a field type that matches the logical type', function () {
    const element = column('ts_type_and_logical_type');
    expect(element.logicalType?.TIMESTAMP?.isAdjustedToUTC).to.equal(false);
    expect(element.converted_type).to.equal(ConvertedType.TIMESTAMP_MICROS);
  });

  it('writes an ENUM field with the ENUM converted type', function () {
    const element = column('enum_type_and_logical_type');
    expect(element.logicalType?.ENUM).to.exist;
    expect(element.converted_type).to.equal(ConvertedType.ENUM);
    expect(row.enum_type_and_logical_type).to.equal('GREEN');
  });

  it('writes no statistics for FLOAT16, which readers order numerically', function () {
    expect(chunk('float16').statistics).to.equal(null);
    expect(chunk('uuid').statistics).to.not.equal(null);
  });

  it('accepts a logical type given as a plain object', function () {
    const element = column('plain_object');
    expect(element.logicalType?.TIMESTAMP?.isAdjustedToUTC).to.equal(true);
    expect(element.logicalType?.TIMESTAMP?.unit.MICROS).to.exist;
  });

  it('writes the logical type of nested LIST and MAP fields', function () {
    expect(column('list').num_children).to.equal(1);
    expect(column('list').logicalType?.LIST).to.exist;

    expect(column('map').num_children).to.equal(1);
    expect(column('map').logicalType?.MAP).to.exist;
  });

  it('leaves fields without a logical type unchanged', function () {
    expect(column('utf8_without_logical_type').logicalType).to.equal(null);
    expect(column('utf8_without_logical_type').converted_type).to.equal(ConvertedType.UTF8);

    // Arrow-based readers read the ENUM converted type as binary, so a plain ENUM field keeps UTF8
    expect(column('enum_without_logical_type').logicalType).to.equal(null);
    expect(column('enum_without_logical_type').converted_type).to.equal(ConvertedType.UTF8);

    expect(column('int64_without_logical_type').logicalType).to.equal(null);
    expect(column('int64_without_logical_type').converted_type).to.equal(null);
  });

  // ParquetReader picks its type from the converted type alone, so these columns read back as they were written
  it('reads logical-type columns back as the values that were written', function () {
    expect(row.ts_micros_utc).to.equal(1700000000123456n);
    expect(row.ts_nanos_utc).to.equal(1700000000000000000n);
    expect(row.date).to.equal(19675);
    expect(Buffer.from(row.string as Buffer).toString()).to.equal('hello');
    expect(row.decimal).to.equal(12345n);
    expect(row.int8).to.equal(-8);
    expect(row.uint64).to.equal(64n);
  });
});

describe('Logical type values', function () {
  const write = async (field: FieldDefinition, value: unknown) => {
    const writer = await ParquetWriter.openFile(new ParquetSchema({ col: field }), 'logical-type-values.parquet');
    try {
      await writer.appendRow({ col: value });
    } finally {
      await writer.close();
    }
  };
  const rejects = async (field: FieldDefinition, value: unknown, message: string) => {
    let error: unknown;
    try {
      await write(field, value);
    } catch (e) {
      error = e;
    }
    expect(String(error)).to.include(message);
  };
  const int = (bitWidth: number, isSigned: boolean) =>
    new LogicalType({ INTEGER: new IntType({ bitWidth, isSigned }) });
  const decimal = (precision: number, scale: number) =>
    new LogicalType({ DECIMAL: new DecimalType({ precision, scale }) });

  it('rejects INTEGER values outside the bit width', async function () {
    await rejects({ type: 'INT32', logicalType: int(8, true) }, 300, 'invalid value for INT8: 300');
    await rejects({ type: 'INT32', logicalType: int(16, false) }, -1, 'invalid value for UINT16: -1');
    await rejects({ type: 'INT32', logicalType: int(32, false) }, 2 ** 32, 'invalid value for UINT32: 4294967296');
    await rejects(
      { type: 'INT32', logicalType: int(32, false) },
      -(2 ** 31) - 1,
      'invalid value for UINT32: -2147483649'
    );
    await rejects(
      { type: 'INT64', logicalType: int(64, false) },
      2n ** 64n,
      'invalid value for UINT64: 18446744073709551616'
    );
    await rejects(
      { type: 'INT64', logicalType: int(64, false) },
      -(2n ** 63n) - 1n,
      'invalid value for UINT64: -9223372036854775809'
    );
    await rejects({ type: 'INT32', logicalType: int(32, false) }, 1.5, 'invalid value for UINT32: 1.5');
  });

  it('accepts INTEGER values within the bit width', async function () {
    await write({ type: 'INT32', logicalType: int(8, true) }, -128);
    await write({ type: 'INT32', logicalType: int(16, false) }, 65535);
    await write({ type: 'INT64', logicalType: int(64, false) }, 2n ** 63n - 1n);
  });

  // The footer as written, without the decoding ParquetReader applies to the statistics
  const rawFooter = (filename: string) => {
    const buffer = fs.readFileSync(filename);
    const metadata = new FileMetaData();
    parquet_util.decodeThrift(metadata, buffer, buffer.length - 8 - buffer.readUInt32LE(buffer.length - 8));
    return metadata;
  };

  it('leaves out the deprecated min/max for UINT_* field types, and reads min/max from min_value/max_value', async function () {
    const filename = 'uint-field-statistics.parquet';
    const writer = await ParquetWriter.openFile(
      new ParquetSchema({ u32: { type: 'UINT_32' }, i32: { type: 'INT32' } }),
      filename
    );
    await writer.appendRow({ u32: 0, i32: 0 });
    await writer.appendRow({ u32: 2 ** 31 - 1, i32: 7 });
    await writer.close();

    const [rawU32, rawI32] = rawFooter(filename).row_groups[0].columns.map((c) => c.meta_data!.statistics!);
    expect([rawU32.min, rawU32.max]).to.deep.equal([null, null]);
    expect(rawU32.min_value).to.not.equal(null);
    expect(rawI32.min).to.not.equal(null);

    const reader = await ParquetReader.openFile(filename);
    const [u32, i32] = reader.metadata!.row_groups[0].columns.map((c) => c.meta_data!.statistics!);
    await reader.close();
    expect([u32.min, u32.max]).to.deep.equal([0, 2 ** 31 - 1]);
    expect([i32.min, i32.max]).to.deep.equal([0, 7]);
  });

  // ParquetReader ignores the logical type, so it reads the upper half back as the signed value with the same bits
  it('writes the upper half of unsigned 32/64-bit INTEGER values', async function () {
    const schema = new ParquetSchema({
      u32: { type: 'INT32', logicalType: int(32, false) },
      u64: { type: 'INT64', logicalType: int(64, false) },
    });
    const readBack = async (rows: ParquetRecord[], filename: string) => {
      const writer = await ParquetWriter.openFile(schema, filename);
      for (const row of rows) await writer.appendRow(row);
      await writer.close();
      const reader = await ParquetReader.openFile(filename);
      const cursor = reader.getCursor();
      const result = [];
      let row;
      while ((row = await cursor.next())) result.push(row);
      const statistics = reader.metadata!.row_groups[0].columns.map((c) => c.meta_data!.statistics!);
      await reader.close();
      return { rows: result, statistics };
    };

    const first = await readBack(
      [
        { u32: 1, u64: 1n },
        { u32: 2 ** 32 - 1, u64: 2n ** 64n - 1n },
      ],
      'logical-type-unsigned-1.parquet'
    );
    expect(first.rows).to.deep.equal([
      { u32: 1, u64: 1n },
      { u32: -1, u64: -1n },
    ]);

    // min and max in unsigned order, stored with the same bits as the values
    const [u32, u64] = first.statistics;
    expect([u32.min_value, u32.max_value]).to.deep.equal([1, -1]);
    expect([u64.min_value, u64.max_value]).to.deep.equal([1n, -1n]);

    // the deprecated min/max use signed order, so unsigned columns leave them out
    for (const column of rawFooter('logical-type-unsigned-1.parquet').row_groups[0].columns) {
      expect(column.meta_data!.statistics!.min_value, 'min_value').to.not.equal(null);
      expect(column.meta_data!.statistics!.min, 'min').to.equal(null);
      expect(column.meta_data!.statistics!.max, 'max').to.equal(null);
    }

    // the signed values read back are accepted and write the same bits again
    const second = await readBack(first.rows, 'logical-type-unsigned-2.parquet');
    expect(second.rows).to.deep.equal(first.rows);
  });

  it('rejects INT32/INT64 DECIMAL values with more digits than the precision', async function () {
    await rejects(
      { type: 'INT32', logicalType: decimal(5, 2) },
      123456,
      'invalid value for DECIMAL(5, 2): 123456, has more than 5 digits'
    );
    await rejects(
      { type: 'INT64', logicalType: decimal(12, 2) },
      -1000000000000n,
      'invalid value for DECIMAL(12, 2): -1000000000000, has more than 12 digits'
    );
    await rejects(
      { type: 'INT32', logicalType: decimal(5, 2) },
      123.45,
      'invalid value for DECIMAL(5, 2): 123.45, expected an unscaled integer'
    );
  });

  it('accepts INT32/INT64 DECIMAL values within the precision', async function () {
    await write({ type: 'INT32', logicalType: decimal(5, 2) }, -99999);
    await write({ type: 'INT64', logicalType: decimal(12, 2) }, 999999999999n);
  });
});

describe('Logical types round trip', function () {
  // Reading a file and writing the rows again must not change them
  it('writes the rows it read back unchanged', async function () {
    const schema = new ParquetSchema({
      ts_micros: { type: 'INT64', logicalType: timestamp(true, MICROS) },
      dec32: { type: 'INT32', logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 5, scale: 2 }) }) },
      dec64: { type: 'INT64', logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 5, scale: 2 }) }) },
    });
    const original = { ts_micros: 1700000000123456n, dec32: 12345, dec64: 12345n };

    const readBack = async (record: ParquetRecord, filename: string) => {
      const writer = await ParquetWriter.openFile(schema, filename);
      await writer.appendRow(record);
      await writer.close();
      const reader = await ParquetReader.openFile(filename);
      const result = await reader.getCursor().next();
      await reader.close();
      return result;
    };

    const first = await readBack(original, 'logical-types-round-trip-1.parquet');
    const second = await readBack(first, 'logical-types-round-trip-2.parquet');
    expect(first).to.deep.equal(original);
    expect(second).to.deep.equal(original);
  });
});

const INVALID_FIELDS: [string, FieldDefinition, string | RegExp][] = [
  [
    'a logical type that conflicts with the field type',
    { type: 'UTF8', logicalType: new LogicalType({ ENUM: new EnumType() }) },
    'invalid logical type ENUM for Column: col, does not match type UTF8',
  ],
  [
    'JSON on a UTF8 field',
    { type: 'UTF8', logicalType: new LogicalType({ JSON: new JsonType() }) },
    'invalid logical type JSON for Column: col, does not match type UTF8',
  ],
  [
    'a timestamp unit that differs from the field type',
    { type: 'TIMESTAMP_MILLIS', logicalType: timestamp(true, MICROS) },
    'invalid logical type TIMESTAMP for Column: col, does not match type TIMESTAMP_MILLIS',
  ],
  [
    'a logical type without a converted type on a field type that has one',
    { type: 'TIMESTAMP_MICROS', logicalType: timestamp(true, NANOS) },
    'invalid logical type TIMESTAMP for Column: col, does not match type TIMESTAMP_MICROS',
  ],
  [
    'DECIMAL precision and scale that differ from the field',
    {
      type: 'DECIMAL',
      precision: 10,
      scale: 2,
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 12, scale: 3 }) }),
    },
    "invalid logical type DECIMAL for Column: col, precision 12 and scale 3 must match the field's precision 10 and scale 2",
  ],
  [
    'DECIMAL precision too large for INT32',
    { type: 'INT32', logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 10, scale: 2 }) }) },
    'invalid logical type DECIMAL for Column: col, precision 10 is too large for primitive type INT32',
  ],
  [
    'DECIMAL precision too large for a FIXED_LEN_BYTE_ARRAY length',
    {
      type: 'FIXED_LEN_BYTE_ARRAY',
      typeLength: 4,
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 10, scale: 2 }) }),
    },
    'invalid logical type DECIMAL for Column: col, precision 10 is too large for primitive type FIXED_LEN_BYTE_ARRAY',
  ],
  [
    'TIME(MILLIS) on INT64',
    { type: 'INT64', logicalType: new LogicalType({ TIME: new TimeType({ isAdjustedToUTC: true, unit: MILLIS }) }) },
    'invalid logical type TIME for Column: col, does not match type INT64',
  ],
  [
    'DECIMAL precision too large for a wide FIXED_LEN_BYTE_ARRAY',
    {
      type: 'FIXED_LEN_BYTE_ARRAY',
      typeLength: 129,
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 1000, scale: 2 }) }),
    },
    'invalid logical type DECIMAL for Column: col, precision 1000 is too large for primitive type FIXED_LEN_BYTE_ARRAY',
  ],
  [
    'TIMESTAMP with two units',
    {
      type: 'INT64',
      logicalType: { TIMESTAMP: { isAdjustedToUTC: true, unit: { MILLIS: {}, MICROS: {} } } } as LogicalType,
    },
    'invalid logical type TIMESTAMP for Column: col, unit must be exactly one of MILLIS, MICROS or NANOS',
  ],
  [
    'TIME with two units',
    { type: 'INT64', logicalType: { TIME: { isAdjustedToUTC: true, unit: { MICROS: {}, NANOS: {} } } } as LogicalType },
    'invalid logical type TIME for Column: col, unit must be exactly one of MILLIS, MICROS or NANOS',
  ],
  [
    'UUID on FIXED_LEN_BYTE_ARRAY without typeLength, reported once',
    { type: 'FIXED_LEN_BYTE_ARRAY', logicalType: new LogicalType({ UUID: new UUIDType() }) },
    /^invalid schema for type: FIXED_LEN_BYTE_ARRAY, for Column: col, typeLength is required$/,
  ],
  [
    'a DECIMAL on FIXED_LEN_BYTE_ARRAY without typeLength',
    {
      type: 'FIXED_LEN_BYTE_ARRAY',
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 30, scale: 2 }) }),
    },
    'invalid schema for type: FIXED_LEN_BYTE_ARRAY, for Column: col, typeLength is required',
  ],
  [
    'TIME without a unit',
    { type: 'INT64', logicalType: { TIME: { isAdjustedToUTC: true } } as LogicalType },
    'invalid logical type TIME for Column: col, unit must be exactly one of MILLIS, MICROS or NANOS',
  ],
  [
    'TIME with an empty unit',
    { type: 'INT64', logicalType: { TIME: { isAdjustedToUTC: true, unit: {} } } as LogicalType },
    'invalid logical type TIME for Column: col, unit must be exactly one of MILLIS, MICROS or NANOS',
  ],
  [
    'TIME on a UTF8 field',
    { type: 'UTF8', logicalType: new LogicalType({ TIME: new TimeType({ isAdjustedToUTC: true, unit: MICROS }) }) },
    'invalid logical type TIME for Column: col, does not match type UTF8',
  ],
  [
    'TIMESTAMP on INT32',
    { type: 'INT32', logicalType: timestamp(true, MILLIS) },
    'invalid logical type TIMESTAMP for Column: col, can not annotate primitive type INT32',
  ],
  [
    'STRING on INT64',
    { type: 'INT64', logicalType: new LogicalType({ STRING: new StringType() }) },
    'invalid logical type STRING for Column: col, can not annotate primitive type INT64',
  ],
  [
    'INTEGER(32) on INT64',
    { type: 'INT64', logicalType: new LogicalType({ INTEGER: new IntType({ bitWidth: 32, isSigned: true }) }) },
    'invalid logical type INTEGER for Column: col, can not annotate primitive type INT64',
  ],
  [
    'an INTEGER bit width that does not exist',
    { type: 'INT32', logicalType: new LogicalType({ INTEGER: new IntType({ bitWidth: 12, isSigned: true }) }) },
    'invalid logical type INTEGER for Column: col, bitWidth must be 8, 16, 32 or 64',
  ],
  [
    'UUID with the wrong length',
    { type: 'FIXED_LEN_BYTE_ARRAY', typeLength: 8, logicalType: new LogicalType({ UUID: new UUIDType() }) },
    'invalid logical type UUID for Column: col, requires typeLength 16',
  ],
  [
    'LIST on a primitive field',
    { type: 'INT32', logicalType: new LogicalType({ LIST: new ListType() }) },
    'invalid logical type LIST for Column: col, can not annotate primitive type INT32',
  ],
  [
    'STRING on a group',
    { logicalType: new LogicalType({ STRING: new StringType() }), fields: { a: { type: 'INT32' } } },
    'invalid logical type STRING for Column: col, can not annotate a group',
  ],
  [
    'a logical type with no member set',
    { type: 'INT64', logicalType: {} },
    'invalid logical type for Column: col, exactly one logical type must be set',
  ],
  [
    'a logical type that is missing a required field',
    { type: 'INT64', logicalType: { TIMESTAMP: { unit: MICROS } } as LogicalType },
    'invalid logical type for Column: col, Required field isAdjustedToUTC is unset!',
  ],
];

describe('Logical type validation', function () {
  for (const [description, field, message] of INVALID_FIELDS) {
    it(`rejects ${description}`, function () {
      assert.throws(() => new ParquetSchema({ col: field }), message);
    });
  }

  it('names nested columns with dots', function () {
    assert.throws(
      () => new ParquetSchema({ a: { fields: { b: { fields: { c: { type: 'UNKNOWN' as 'INT32' } } } } } }),
      'Invalid parquet type: UNKNOWN, for Column: a.b.c'
    );
  });

  it('reports a DECIMAL precision too large for INT64 once', function () {
    const field: FieldDefinition = {
      type: 'INT64',
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 20, scale: 2 }) }),
    };
    assert.throws(
      () => new ParquetSchema({ col: field }),
      /^invalid schema for type: DECIMAL and primitive type: INT64 for Column: col, can not handle precision over 18$/
    );
  });
});
