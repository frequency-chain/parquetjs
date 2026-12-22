import { assert, expect } from 'chai';
import fs from 'fs';
import { ParquetSchema, ParquetWriter, ParquetReader, ParquetFieldBuilder } from '../parquet';
import {
  ConvertedType,
  DateType,
  DecimalType,
  EnumType,
  FileMetaData,
  GeographyType,
  GeometryType,
  Float16Type,
  IntType,
  JsonType,
  ListType,
  LogicalType,
  MapType,
  MicroSeconds,
  MilliSeconds,
  NullType,
  NanoSeconds,
  SchemaElement,
  ColumnChunk,
  StringType,
  TimestampType,
  TimeType,
  TimeUnit,
  UUIDType,
  VariantType,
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
  let row: ParquetRecord;

  const column = (name: string) => {
    const element = footer.find((e) => e.name === name);
    expect(element, `footer element ${name}`).to.exist;
    return element!;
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
      enum_without_logical_type: { type: 'ENUM' },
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
      uuid: Buffer.alloc(16, 0xab),
      float16: Buffer.from([0x00, 0x3c]),
      ts_type_and_logical_type: new Date('2023-11-14T22:13:20.123Z'),
      plain_object: 1700000000000000n,
      list: { list: [{ element: 1 }, { element: 2 }] },
      map: { key_value: [{ key: 'a', value: 1 }] },
      enum_type_and_logical_type: 'GREEN',
      enum_without_logical_type: 'BLUE',
      utf8_without_logical_type: 'plain',
      int64_without_logical_type: 1n,
    });
    await writer.close();

    const reader = await ParquetReader.openFile(filename);
    footer = reader.metadata!.schema;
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

  it('accepts a logical type given as a plain object', function () {
    const element = column('plain_object');
    expect(element.logicalType?.TIMESTAMP?.isAdjustedToUTC).to.equal(true);
    expect(element.logicalType?.TIMESTAMP?.unit.MICROS).to.exist;
  });

  it('writes the Variant specification version, defaulting to 1 without changing the schema', async function () {
    const variant = new LogicalType({ VARIANT: new VariantType() });
    const schema = new ParquetSchema({
      v: {
        logicalType: variant,
        fields: { metadata: { type: 'BYTE_ARRAY' }, value: { type: 'BYTE_ARRAY' } },
      },
    });
    const filename = 'logical-types-variant.parquet';
    const writer = await ParquetWriter.openFile(schema, filename);
    await writer.appendRow({ v: { metadata: Buffer.from([1]), value: Buffer.from([2]) } });
    await writer.close();

    const reader = await ParquetReader.openFile(filename);
    const element = reader.metadata!.schema.find((e) => e.name === 'v')!;
    await reader.close();
    fs.unlinkSync(filename);

    expect(element.logicalType?.VARIANT?.specification_version).to.equal(1);
    expect(variant.VARIANT?.specification_version ?? null).to.equal(null);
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

describe('Statistics of logical type columns', function () {
  const decimal = (precision: number, scale: number) =>
    new LogicalType({ DECIMAL: new DecimalType({ precision, scale }) });

  // The footer as written, without the decoding ParquetReader applies to the statistics
  const rawFooter = (filename: string) => {
    const buffer = fs.readFileSync(filename);
    const metadata = new FileMetaData();
    parquet_util.decodeThrift(metadata, buffer, buffer.length - 8 - buffer.readUInt32LE(buffer.length - 8));
    return metadata;
  };

  it('orders and writes string statistics as UTF-8 bytes', async function () {
    // JavaScript orders U+10000 (a surrogate pair) before U+E000; UTF-8 bytes order it after
    const values = ['\uE000', '\u{10000}', 'é', '\uE000'];
    const schema = new ParquetSchema({
      string: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ STRING: new StringType() }) },
      utf8: { type: 'UTF8' },
    });
    const writer = await ParquetWriter.openFile(schema, 'logical-type-string-statistics.parquet');
    for (const value of values) await writer.appendRow({ string: value, utf8: value });
    await writer.close();

    for (const column of rawFooter('logical-type-string-statistics.parquet').row_groups[0].columns) {
      const statistics = column.meta_data!.statistics!;
      const name = column.meta_data!.path_in_schema.join('.');
      expect(Buffer.from(statistics.min_value).toString('hex'), name).to.equal('c3a9');
      expect(Buffer.from(statistics.max_value).toString('hex'), name).to.equal('f0908080');
      expect(Number(statistics.distinct_count), name).to.equal(3);
    }

    // The column index is written next to the footer, so read it as ParquetReader does
    const reader = await ParquetReader.openFile('logical-type-string-statistics.parquet');
    try {
      for (const name of ['string', 'utf8']) {
        const columnIndex = await reader.envelopeReader!.readColumnIndex(name, 0, {});
        expect(
          columnIndex.min_values.map((v) => Buffer.from(v).toString('hex')),
          name
        ).to.deep.equal(['c3a9']);
        expect(
          columnIndex.max_values.map((v) => Buffer.from(v).toString('hex')),
          name
        ).to.deep.equal(['f0908080']);
      }
    } finally {
      await reader.close();
    }
  });

  // Writes the rows and returns the hex min_value/max_value of each column, from the footer as written
  const footerStatistics = async (schema: ParquetSchema, rows: ParquetRecord[], filename: string) => {
    const writer = await ParquetWriter.openFile(schema, filename);
    for (const row of rows) await writer.appendRow(row);
    await writer.close();
    return Object.fromEntries(
      rawFooter(filename).row_groups[0].columns.map((column) => {
        const statistics = column.meta_data!.statistics;
        const hex = (value: Buffer | null | undefined) => (value ? Buffer.from(value).toString('hex') : value);
        return [
          column.meta_data!.path_in_schema.join('.'),
          statistics ? [hex(statistics.min_value), hex(statistics.max_value)] : undefined,
        ];
      })
    );
  };

  it('orders DECIMAL statistics on BYTE_ARRAY and FIXED_LEN_BYTE_ARRAY by the signed value', async function () {
    const schema = new ParquetSchema({
      fixed: { type: 'FIXED_LEN_BYTE_ARRAY', typeLength: 2, logicalType: decimal(4, 2) },
      bytes: { type: 'BYTE_ARRAY', logicalType: decimal(4, 2) },
    });
    // -0.01, 0.01, 1.27 and 2.56; as unsigned bytes ffff and ff would be the largest, and 7f larger than 0100
    const rows = [
      { fixed: Buffer.from('ffff', 'hex'), bytes: Buffer.from('ff', 'hex') },
      { fixed: Buffer.from('0001', 'hex'), bytes: Buffer.from('01', 'hex') },
      { fixed: Buffer.from('007f', 'hex'), bytes: Buffer.from('7f', 'hex') },
      { fixed: Buffer.from('0100', 'hex'), bytes: Buffer.from('0100', 'hex') },
    ];
    expect(await footerStatistics(schema, rows, 'logical-type-decimal-statistics.parquet')).to.deep.equal({
      fixed: ['ffff', '0100'],
      bytes: ['ff', '0100'],
    });
  });

  it('compares numbers given as strings with the other numbers of a column', async function () {
    const schema = new ParquetSchema({ int64: { type: 'INT64' }, double: { type: 'DOUBLE' } });
    const rows = [
      { int64: 10, double: 10 },
      { int64: '5', double: '5.5' },
      { int64: 20, double: 20 },
    ];
    expect(await footerStatistics(schema, rows, 'logical-type-mixed-statistics.parquet')).to.deep.equal({
      int64: ['0500000000000000', '1400000000000000'],
      double: ['0000000000001640', '0000000000003440'],
    });
  });

  it('writes no statistics for GEOMETRY and GEOGRAPHY, which have no sort order', async function () {
    const schema = new ParquetSchema({
      geometry: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ GEOMETRY: new GeometryType() }) },
      geography: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ GEOGRAPHY: new GeographyType() }) },
    });
    const rows = [{ geometry: Buffer.from('01', 'hex'), geography: Buffer.from('02', 'hex') }];
    expect(await footerStatistics(schema, rows, 'logical-type-geo-statistics.parquet')).to.deep.equal({
      geometry: undefined,
      geography: undefined,
    });
  });

  it('writes no statistics for INTERVAL, which has no sort order', async function () {
    const schema = new ParquetSchema({ interval: { type: 'INTERVAL' } });
    const rows = [{ interval: { months: 1, days: 2, milliseconds: 3 } }];
    expect(await footerStatistics(schema, rows, 'logical-type-interval-statistics.parquet')).to.deep.equal({
      interval: undefined,
    });
  });

  it('writes no statistics for FLOAT16, which readers order numerically', async function () {
    const schema = new ParquetSchema({
      float16: {
        type: 'FIXED_LEN_BYTE_ARRAY',
        typeLength: 2,
        logicalType: new LogicalType({ FLOAT16: new Float16Type() }),
      },
      uuid: { type: 'FIXED_LEN_BYTE_ARRAY', typeLength: 16, logicalType: new LogicalType({ UUID: new UUIDType() }) },
    });
    const rows = [{ float16: Buffer.from([0x00, 0x3c]), uuid: Buffer.alloc(16, 0xab) }];
    const statistics = await footerStatistics(schema, rows, 'logical-type-float16-statistics.parquet');
    expect(statistics.float16).to.equal(undefined);
    expect(statistics.uuid).to.not.equal(undefined);
  });

  it('computes statistics from the stored values', async function () {
    const time = (unit: TimeUnit) => new LogicalType({ TIME: new TimeType({ isAdjustedToUTC: true, unit }) });
    const schema = new ParquetSchema({
      int64: { type: 'INT64' },
      timestamp: { type: 'TIMESTAMP_MICROS' },
      millis: { type: 'INT32', logicalType: time(MILLIS) },
      nanos: { type: 'INT64', logicalType: time(NANOS) },
      decimal: { type: 'DECIMAL', typeLength: 2, precision: 4, scale: 2 },
    });
    const timeValue = (value: number, unit: string) => ({ value: BigInt(value), unit, isAdjustedToUTC: true });
    const rows = [500, 100, 900].map((v, i) => ({
      // as text '10' < '100' < '9'
      int64: ['9', '10', '100'][i],
      // a Date of 1 ms is 1000 microseconds, more than 900
      timestamp: i === 0 ? new Date(1) : BigInt(v),
      millis: timeValue(v, 'MILLIS'),
      nanos: timeValue(v, 'NANOS'),
      // -0.01, 0.01 and 0.02
      decimal: Buffer.from(['ffff', '0001', '0002'][i], 'hex'),
    }));
    expect(await footerStatistics(schema, rows, 'logical-type-stored-statistics.parquet')).to.deep.equal({
      int64: ['0900000000000000', '6400000000000000'],
      timestamp: ['6400000000000000', 'e803000000000000'],
      millis: ['64000000', '84030000'],
      nanos: ['6400000000000000', '8403000000000000'],
      decimal: ['ffff', '0002'],
    });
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
    'legacy DECIMAL precision too large for a FIXED_LEN_BYTE_ARRAY length',
    { type: 'DECIMAL', typeLength: 2, precision: 10, scale: 2 },
    'invalid schema for type: DECIMAL, for Column: col, precision 10 is too large for primitive type FIXED_LEN_BYTE_ARRAY',
  ],
  [
    'legacy DECIMAL with a zero typeLength',
    { type: 'DECIMAL', typeLength: 0, precision: 10, scale: 2 },
    'invalid schema for type: DECIMAL, for Column: col, typeLength must be greater than 0',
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
    'a DECIMAL on FIXED_LEN_BYTE_ARRAY without typeLength, reported once',
    {
      type: 'FIXED_LEN_BYTE_ARRAY',
      logicalType: new LogicalType({ DECIMAL: new DecimalType({ precision: 30, scale: 2 }) }),
    },
    /^invalid schema for type: FIXED_LEN_BYTE_ARRAY, for Column: col, typeLength is required$/,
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
  [
    'TIMESTAMP on FIXED_LEN_BYTE_ARRAY(12), which parquetjs does not support yet',
    { type: 'FIXED_LEN_BYTE_ARRAY', typeLength: 12, logicalType: timestamp(true, NANOS) },
    'invalid logical type TIMESTAMP for Column: col, on primitive type FIXED_LEN_BYTE_ARRAY is not supported yet',
  ],
  [
    'a required UNKNOWN field',
    { type: 'INT32', logicalType: new LogicalType({ UNKNOWN: new NullType() }) },
    'invalid logical type UNKNOWN for Column: col, the column is always null, so the field can not be required',
  ],
  [
    'LIST on a group without a repeated group',
    { logicalType: new LogicalType({ LIST: new ListType() }), fields: { element: { type: 'INT32' } } },
    'invalid logical type LIST for Column: col, must contain a single repeated group named list',
  ],
  [
    'LIST whose repeated group is not named list',
    {
      logicalType: new LogicalType({ LIST: new ListType() }),
      fields: { items: { repeated: true, fields: { element: { type: 'INT32' } } } },
    },
    'invalid logical type LIST for Column: col, must contain a single repeated group named list',
  ],
  [
    'a repeated LIST group',
    {
      repeated: true,
      logicalType: new LogicalType({ LIST: new ListType() }),
      fields: { list: { repeated: true, fields: { element: { type: 'INT32' } } } },
    },
    'invalid logical type LIST for Column: col, must be required or optional, not repeated',
  ],
  [
    'LIST with two element fields',
    {
      logicalType: new LogicalType({ LIST: new ListType() }),
      fields: { list: { repeated: true, fields: { a: { type: 'INT32' }, b: { type: 'INT32' } } } },
    },
    'invalid logical type LIST for Column: col, the list group must contain a single required or optional field named element',
  ],
  [
    'LIST with a repeated element',
    {
      logicalType: new LogicalType({ LIST: new ListType() }),
      fields: { list: { repeated: true, fields: { element: { type: 'INT32', repeated: true } } } },
    },
    'invalid logical type LIST for Column: col, the list group must contain a single required or optional field named element',
  ],
  [
    'MAP with an optional key',
    {
      logicalType: new LogicalType({ MAP: new MapType() }),
      fields: { key_value: { repeated: true, fields: { key: { type: 'UTF8', optional: true } } } },
    },
    'invalid logical type MAP for Column: col, the key_value group must contain a required field named key, as its first field',
  ],
  [
    'MAP with the value before the key',
    {
      logicalType: new LogicalType({ MAP: new MapType() }),
      fields: {
        key_value: { repeated: true, fields: { value: { type: 'INT32', optional: true }, key: { type: 'UTF8' } } },
      },
    },
    'invalid logical type MAP for Column: col, the key_value group must contain a required field named key, as its first field',
  ],
  [
    'MAP with a third field',
    {
      logicalType: new LogicalType({ MAP: new MapType() }),
      fields: {
        key_value: {
          repeated: true,
          fields: { key: { type: 'UTF8' }, value: { type: 'INT32' }, extra: { type: 'INT32' } },
        },
      },
    },
    'invalid logical type MAP for Column: col, the key_value group may only contain a required or optional field named value after key',
  ],
  [
    'VARIANT without metadata',
    { logicalType: new LogicalType({ VARIANT: new VariantType() }), fields: { value: { type: 'BYTE_ARRAY' } } },
    'invalid logical type VARIANT for Column: col, must contain a required BYTE_ARRAY field named metadata',
  ],
  [
    'VARIANT with a UTF8 metadata field',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: { metadata: { type: 'UTF8' }, value: { type: 'BYTE_ARRAY' } },
    },
    'invalid logical type VARIANT for Column: col, must contain a required BYTE_ARRAY field named metadata',
  ],
  [
    'VARIANT with an optional value but no typed_value',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: { metadata: { type: 'BYTE_ARRAY' }, value: { type: 'BYTE_ARRAY', optional: true } },
    },
    'invalid logical type VARIANT for Column: col, must contain a BYTE_ARRAY field named value, required unless',
  ],
  [
    'VARIANT with a STRING logical type on metadata',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: {
        metadata: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ STRING: new StringType() }) },
        value: { type: 'BYTE_ARRAY' },
      },
    },
    'invalid logical type VARIANT for Column: col, must contain a required BYTE_ARRAY field named metadata',
  ],
  [
    'VARIANT with a JSON logical type on value',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: {
        metadata: { type: 'BYTE_ARRAY' },
        value: { type: 'BYTE_ARRAY', logicalType: new LogicalType({ JSON: new JsonType() }) },
      },
    },
    'invalid logical type VARIANT for Column: col, must contain a BYTE_ARRAY field named value, required unless',
  ],
  [
    'VARIANT with a required value next to typed_value',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: {
        metadata: { type: 'BYTE_ARRAY' },
        value: { type: 'BYTE_ARRAY' },
        typed_value: { type: 'INT64', optional: true },
      },
    },
    'invalid logical type VARIANT for Column: col, must contain a BYTE_ARRAY field named value, required unless',
  ],
  [
    'VARIANT with a repeated typed_value',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: {
        metadata: { type: 'BYTE_ARRAY' },
        value: { type: 'BYTE_ARRAY', optional: true },
        typed_value: { type: 'INT64', repeated: true },
      },
    },
    'invalid logical type VARIANT for Column: col, the typed_value field must be optional',
  ],
  [
    'VARIANT with a required typed_value',
    {
      logicalType: new LogicalType({ VARIANT: new VariantType() }),
      fields: {
        metadata: { type: 'BYTE_ARRAY' },
        value: { type: 'BYTE_ARRAY', optional: true },
        typed_value: { type: 'INT64' },
      },
    },
    'invalid logical type VARIANT for Column: col, the typed_value field must be optional',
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

  it('accepts the LIST, MAP and VARIANT structures LogicalTypes.md describes', function () {
    new ParquetSchema({
      list: {
        logicalType: new LogicalType({ LIST: new ListType() }),
        fields: { list: { repeated: true, fields: { element: { type: 'INT32', optional: true } } } },
      },
      set: {
        optional: true,
        logicalType: new LogicalType({ MAP: new MapType() }),
        fields: { key_value: { repeated: true, fields: { key: { type: 'UTF8' } } } },
      },
      variant: {
        logicalType: new LogicalType({ VARIANT: new VariantType() }),
        fields: { metadata: { type: 'BYTE_ARRAY' }, value: { type: 'BYTE_ARRAY' } },
      },
      shredded: {
        logicalType: new LogicalType({ VARIANT: new VariantType() }),
        fields: {
          metadata: { type: 'BYTE_ARRAY' },
          value: { type: 'BYTE_ARRAY', optional: true },
          typed_value: { type: 'INT64', optional: true },
        },
      },
    });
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
