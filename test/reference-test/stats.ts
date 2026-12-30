import Int64 from 'node-int64';
import { unsupported } from './read-all.test';

/**
 * Helper function to return the data for the stats of the parquet file
 *
 * If the stats have been manually parsed, returns [true, data]
 * If the stats have not been manually parsed returns [false, null]
 */
export function getStats(filename: string): [true, any] | [false, null] {
  switch (filename) {
    case 'alltypes_dictionary.parquet':
      return [
        true,
        [
          {
            id: null,
            bool_col: null,
            tinyint_col: null,
            smallint_col: null,
            int_col: null,
            bigint_col: null,
            float_col: null,
            double_col: null,
            date_string_col: null,
            string_col: null,
            timestamp_col: null,
          },
        ],
      ];
    case 'alltypes_plain.parquet':
      return [
        true,
        [
          {
            id: null,
            bool_col: null,
            tinyint_col: null,
            smallint_col: null,
            int_col: null,
            bigint_col: null,
            float_col: null,
            double_col: null,
            date_string_col: null,
            string_col: null,
            timestamp_col: null,
          },
        ],
      ];
    case 'alltypes_plain.snappy.parquet':
      return [
        true,
        [
          {
            id: null,
            bool_col: null,
            tinyint_col: null,
            smallint_col: null,
            int_col: null,
            bigint_col: null,
            float_col: null,
            double_col: null,
            date_string_col: null,
            string_col: null,
            timestamp_col: null,
          },
        ],
      ];
    case 'alltypes_tiny_pages.parquet':
      return [
        true,
        [
          {
            id: {
              max: 7299,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 7299,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            bool_col: {
              max: true,
              min: false,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: true,
              min_value: false,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            tinyint_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            smallint_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            int_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            bigint_col: {
              max: 90n,
              min: 0n,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 90n,
              min_value: 0n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            float_col: {
              max: 9.899999618530273,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9.899999618530273,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            double_col: {
              max: 90.89999999999999,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 90.89999999999999,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            date_string_col: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: '12/31/10',
              min_value: '01/01/09',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            string_col: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: '9',
              min_value: '0',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            timestamp_col: {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            year: {
              max: 2010,
              min: 2009,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 2010,
              min_value: 2009,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            month: {
              max: 12,
              min: 1,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 12,
              min_value: 1,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];

    case 'alltypes_tiny_pages_plain.parquet':
      return [
        true,
        [
          {
            id: {
              max: 7299,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 7299,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            bool_col: {
              max: true,
              min: false,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: true,
              min_value: false,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            tinyint_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            smallint_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            int_col: {
              max: 9,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            bigint_col: {
              max: 90n,
              min: 0n,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 90n,
              min_value: 0n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            float_col: {
              max: 9.899999618530273,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 9.899999618530273,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            double_col: {
              max: 90.89999999999999,
              min: 0,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 90.89999999999999,
              min_value: 0,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            date_string_col: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: '12/31/10',
              min_value: '01/01/09',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            string_col: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: '9',
              min_value: '0',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            timestamp_col: {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            year: {
              max: 2010,
              min: 2009,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 2010,
              min_value: 2009,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            month: {
              max: 12,
              min: 1,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 12,
              min_value: 1,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'binary.parquet':
      return [
        true,
        [
          {
            foo: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: Buffer.from([11]),
              min_value: Buffer.from([0]),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'byte_array_decimal.parquet':
      return [true, [{ value: null }]];
    case 'byte_stream_split.zstd.parquet':
      return [
        true,
        [
          {
            f32: {
              max: 2.3831448554992676,
              min: -2.772592782974243,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 2.3831448554992676,
              min_value: -2.772592782974243,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            f64: {
              max: 2.6962240525635797,
              min: -3.0461430547999266,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 2.6962240525635797,
              min_value: -3.0461430547999266,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'concatenated_gzip_members.parquet':
      return [
        true,
        [
          {
            long_col: {
              max: undefined,
              min: undefined,
              null_count: null,
              distinct_count: null,
              max_value: 513n,
              min_value: 1n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'data_index_bloom_encoding_stats.parquet':
      return [
        true,
        [
          {
            String: {
              max: undefined,
              min: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 'today',
              min_value: 'Hello',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'data_index_bloom_encoding_with_length.parquet':
      return [
        true,
        [
          {
            String: {
              max: undefined,
              min: undefined,
              null_count: null,
              distinct_count: null,
              max_value: 'today',
              min_value: 'Hello',
              is_max_value_exact: true,
              is_min_value_exact: true,
            },
          },
        ],
      ];
    case 'datapage_v1-corrupt-checksum.parquet':
      return [true, [{ a: null, b: null }]];
    case 'datapage_v1-snappy-compressed-checksum.parquet':
      return [true, [{ a: null, b: null }]];
    case 'datapage_v1-uncompressed-checksum.parquet':
      return [true, [{ a: null, b: null }]];
    case 'dict-page-offset-zero.parquet':
      return [
        true,
        [
          {
            l_partkey: {
              max: 1552,
              min: 1552,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 1552,
              min_value: 1552,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'fixed_length_byte_array.parquet':
      return [
        true,
        [
          {
            flba_field: {
              max: undefined,
              min: undefined,
              null_count: new Int64(105),
              distinct_count: null,
              max_value: Buffer.from([0, 0, 3, 232]),
              min_value: Buffer.from([0, 0, 0, 1]),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'fixed_length_decimal.parquet':
      return [
        true,
        [
          {
            value: {
              max: Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 96]),
              min: Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 200]),
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'fixed_length_decimal_legacy.parquet':
      return [
        true,
        [
          {
            value: {
              max: Buffer.from([0, 0, 0, 0, 9, 96]),
              min: Buffer.from([0, 0, 0, 0, 0, 200]),
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'float16_nonzeros_and_nans.parquet':
      return [
        true,
        [
          {
            x: {
              max: Buffer.from([0, 64]),
              min: Buffer.from([0, 192]),
              null_count: new Int64(1),
              distinct_count: null,
              max_value: Buffer.from([0, 64]),
              min_value: Buffer.from([0, 192]),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'float16_zeros_and_nans.parquet':
      return [
        true,
        [
          {
            x: {
              max: Buffer.from([0, 0]),
              min: Buffer.from([0, 128]),
              null_count: new Int64(1),
              distinct_count: null,
              max_value: Buffer.from([0, 0]),
              min_value: Buffer.from([0, 128]),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'int32_decimal.parquet':
      return [
        true,
        [
          {
            value: {
              max: 24,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'int32_with_null_pages.parquet':
      return [
        true,
        [
          {
            int32_field: {
              max: 2145722375,
              min: -2136906554,
              null_count: new Int64(275),
              distinct_count: null,
              max_value: 2145722375,
              min_value: -2136906554,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'int64_decimal.parquet':
      return [
        true,
        [
          {
            value: {
              max: 24,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'json.parquet':
      return [
        true,
        [
          {
            json_field: {
              max: undefined,
              min: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              max_value: { a: 1 },
              min_value: [1, null, 3],
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'list_columns.parquet':
      return [
        true,
        [
          {
            'int64_list,list,item': {
              max: 4n,
              min: 1n,
              null_count: new Int64(1),
              distinct_count: null,
              max_value: 4n,
              min_value: 1n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'utf8_list,list,item': {
              max: undefined,
              min: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              max_value: 'xyz',
              min_value: 'abc',
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nan_in_stats.parquet':
      return [
        true,
        [
          {
            x: {
              max: NaN,
              min: 1,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: NaN,
              min_value: 1,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nation.dict-malformed.parquet':
      return [
        true,
        [
          {
            nation_key: null,
            name: null,
            region_key: null,
            comment_col: null,
          },
        ],
      ];
    case 'nested_lists.snappy.parquet':
      return [
        true,
        [
          {
            'a,list,element,list,element,list,element': {
              max: 'f',
              min: 'a',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(3),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            b: {
              max: 1,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nested_maps.snappy.parquet':
      return [
        true,
        [
          {
            'a,key_value,key': {
              max: 'f',
              min: 'a',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'a,key_value,value,key_value,key': {
              max: 5,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(2),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'a,key_value,value,key_value,value': {
              max: true,
              min: false,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(2),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            b: {
              max: 1,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            c: {
              max: 1,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nonnullable.impala.parquet':
      return [
        true,
        [
          {
            ID: {
              max: 8n,
              min: 8n,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'Int_Array,list,element': {
              max: -1,
              min: -1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_array_array,list,element,list,element': {
              max: -1,
              min: -2,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'Int_Map,map,key': {
              max: 'k1',
              min: 'k1',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'Int_Map,map,value': {
              max: -1,
              min: -1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_map_array,list,element,map,key': {
              max: 'k1',
              min: 'k1',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(3),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_map_array,list,element,map,value': {
              max: 1,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(3),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,a': {
              max: -1,
              min: -1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,B,list,element': {
              max: -1,
              min: -1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,c,D,list,element,list,element,e': {
              max: -1,
              min: -1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,c,D,list,element,list,element,f': {
              max: 'nonnullable',
              min: 'nonnullable',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,G,map,key': {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_Struct,G,map,value,h,i,list,element': {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'null_list.parquet':
      return [
        true,
        [
          {
            'emptylist,list,item': {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nulls.snappy.parquet':
      return [
        true,
        [
          {
            'b_struct,b_c_int': {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(8),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'nullable.impala.parquet':
      return [
        true,
        [
          {
            id: {
              max: 7n,
              min: 1n,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(0),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_array,list,element': {
              max: 3,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(8),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_array_Array,list,element,list,element': {
              max: 6,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(10),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_map,map,key': {
              max: 'k3',
              min: 'k1',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(4),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_map,map,value': {
              max: 100,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(7),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_Map_Array,list,element,map,key': {
              max: 'k3',
              min: 'k1',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(8),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'int_Map_Array,list,element,map,value': {
              max: 1,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(9),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,A': {
              max: 7,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(5),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,b,list,element': {
              max: 3,
              min: 1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(6),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,C,d,list,element,list,element,E': {
              max: 11,
              min: -10,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(13),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,C,d,list,element,list,element,F': {
              max: 'c',
              min: 'aaa',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(13),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,g,map,key': {
              max: 'g5',
              min: 'foo',
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(4),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            'nested_struct,g,map,value,H,i,list,element': {
              max: 3.3,
              min: 1.1,
              max_value: undefined,
              min_value: undefined,
              null_count: new Int64(9),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'overflow_i16_page_cnt.parquet':
      return [
        true,
        [
          {
            inc: {
              max: false,
              min: false,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: false,
              min_value: false,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'plain-dict-uncompressed-checksum.parquet':
      return [
        true,
        [
          {
            long_field: {
              max: 0n,
              min: 0n,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 0n,
              min_value: 0n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            binary_field: {
              max: Buffer.from('a655fd0e-9949-4059-bcae-fd6a002a4652', 'utf8'),
              min: Buffer.from('a655fd0e-9949-4059-bcae-fd6a002a4652', 'utf8'),
              null_count: new Int64(0),
              distinct_count: null,
              max_value: Buffer.from('a655fd0e-9949-4059-bcae-fd6a002a4652', 'utf8'),
              min_value: Buffer.from('a655fd0e-9949-4059-bcae-fd6a002a4652', 'utf8'),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'repeated_no_annotation.parquet':
      return [
        true,
        [
          {
            id: null,
            'phoneNumbers,phone,number': null,
            'phoneNumbers,phone,kind': null,
          },
        ],
      ];
    case 'rle-dict-snappy-checksum.parquet':
      return [
        true,
        [
          {
            long_field: {
              max: 0n,
              min: 0n,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 0n,
              min_value: 0n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            binary_field: {
              max: Buffer.from('c95e263a-f5d4-401f-8107-5ca7146a1f98', 'utf8'),
              min: Buffer.from('c95e263a-f5d4-401f-8107-5ca7146a1f98', 'utf8'),
              null_count: new Int64(0),
              distinct_count: null,
              max_value: Buffer.from('c95e263a-f5d4-401f-8107-5ca7146a1f98', 'utf8'),
              min_value: Buffer.from('c95e263a-f5d4-401f-8107-5ca7146a1f98', 'utf8'),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'rle-dict-uncompressed-corrupt-checksum.parquet':
      return [
        true,
        [
          {
            long_field: {
              max: 0n,
              min: 0n,
              null_count: new Int64(0),
              distinct_count: null,
              max_value: 0n,
              min_value: 0n,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
            binary_field: {
              max: Buffer.from('6325c32b-f417-41aa-9e02-9b8601542aff', 'utf8'),
              min: Buffer.from('6325c32b-f417-41aa-9e02-9b8601542aff', 'utf8'),
              null_count: new Int64(0),
              distinct_count: null,
              max_value: Buffer.from('6325c32b-f417-41aa-9e02-9b8601542aff', 'utf8'),
              min_value: Buffer.from('6325c32b-f417-41aa-9e02-9b8601542aff', 'utf8'),
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    case 'single_nan.parquet':
      return [
        true,
        [
          {
            mycol: {
              max: undefined,
              max_value: undefined,
              min: undefined,
              min_value: undefined,
              null_count: new Int64(1),
              distinct_count: null,
              is_max_value_exact: null,
              is_min_value_exact: null,
            },
          },
        ],
      ];
    default: {
      if (!unsupported.includes(filename)) {
        return [true, 'Please provide the statistics of the parquet file for comparison'];
      }
      return [false, null];
    }
  }
}
