declare module 'encoding-japanese' {
  export type EncodingName =
    | 'UTF8'
    | 'UTF16'
    | 'UTF16BE'
    | 'UTF16LE'
    | 'SJIS'
    | 'EUCJP'
    | 'JIS'
    | 'ASCII'
    | 'BINARY'
    | 'AUTO'
    | 'UNICODE';

  const Encoding: {
    detect(data: Uint8Array | number[] | string): EncodingName | false;
    convert(
      data: Uint8Array | number[] | string,
      options: {
        to: EncodingName;
        from?: EncodingName;
        type?: 'string' | 'arraybuffer' | 'array';
        bom?: boolean | string;
      }
    ): number[] | ArrayBuffer | string;
    stringToCode(str: string): number[];
    codeToString(codes: number[] | Uint8Array): string;
  };

  export default Encoding;
}
