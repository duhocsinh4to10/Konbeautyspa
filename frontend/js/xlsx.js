// Ghi file Excel (.xlsx) ngay trên trình duyệt, không cần thư viện. File .xlsx là một file zip chứa các trang XML.
// sheet: { name, widths, freeze, merges, rows: [{ h, cells: [ô, ...] }] }; ô: null hoặc { v, s, fx } (giá trị, kiểu, công thức).
const x = s =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const colName = n => (n > 25 ? colName(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
const FONTS = ['', '<b/>', '<b/>'],
  FILLS = ['none', 'gray125', 'FFDCDCDC', 'FFF1E4DC', 'FFF4F2F0'];
// tên kiểu: [phông, nền, viền, định dạng số, căn ngang, xuống dòng]
const STYLES = {
  none: [0, 0, 0, 0, '', 0],
  title: [2, 0, 0, 0, 'center', 0],
  sub: [1, 0, 0, 0, 'center', 0],
  head: [1, 2, 1, 0, 'center', 1],
  text: [0, 0, 1, 0, '', 1],
  mid: [0, 0, 1, 0, 'center', 0],
  date: [0, 0, 1, 165, 'center', 0],
  num: [0, 0, 1, 164, '', 0],
  day: [1, 3, 1, 164, '', 0],
  sum: [1, 4, 1, 164, '', 0],
  sumt: [1, 4, 1, 0, '', 0],
};
const KEYS = Object.keys(STYLES);
const stylesXml = () =>
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="dd/mm"/></numFmts><fonts count="3">${FONTS.map((b, i) => `<font>${b}<sz val="${i === 2 ? 16 : 11}"/><name val="Arial"/></font>`).join('')}</fonts><fills count="${FILLS.length}">${FILLS.map((c, i) => `<fill><patternFill patternType="${i < 2 ? c : 'solid'}">${i < 2 ? '' : `<fgColor rgb="${c}"/>`}</patternFill></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(s => `<${s} style="thin"><color rgb="FFBFBFBF"/></${s}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${KEYS.length}">${Object.values(
    STYLES,
  )
    .map(
      ([fo, fi, bo, nf, h, w]) =>
        `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}${w ? ' wrapText="1"' : ''}/></xf>`,
    )
    .join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const cell = (c, at) => {
  if (!c) return '';
  const s = ` r="${at}" s="${KEYS.indexOf(c.s || 'none')}"`;
  if (c.fx) return `<c${s}><f>${x(c.fx)}</f><v>${c.v}</v></c>`;
  if (typeof c.v === 'number') return `<c${s}><v>${c.v}</v></c>`;
  return c.v == null || c.v === '' ? `<c${s}/>` : `<c${s} t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
};
const sheetXml = t =>
  `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0">${t.freeze ? `<pane ySplit="${t.freeze}" topLeftCell="A${t.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${t.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${t.rows
    .map(
      (r, n) =>
        `<row r="${n + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ''}>${r.cells.map((c, i) => cell(c, colName(i) + (n + 1))).join('')}</row>`,
    )
    .join(
      '',
    )}</sheetData>${t.merges?.length ? `<mergeCells count="${t.merges.length}">${t.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = b => {
  let c = ~0;
  for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
function zip(files) {
  const enc = new TextEncoder(),
    out = [],
    dir = [];
  let at = 0;
  const pack = (sizes, vals) => {
    const v = new DataView(new ArrayBuffer(sizes.reduce((a, b) => a + b, 0)));
    let o = 0;
    sizes.forEach((n, i) => {
      n === 2 ? v.setUint16(o, vals[i], true) : v.setUint32(o, vals[i], true);
      o += n;
    });
    return new Uint8Array(v.buffer);
  };
  for (const [name, body] of files) {
    const n = enc.encode(name),
      b = enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + body),
      info = [20, 0x800, 0, 0, 0x21, crc(b), b.length, b.length, n.length, 0],
      size = [2, 2, 2, 2, 2, 4, 4, 4, 2, 2],
      h = pack([4, ...size], [0x04034b50, ...info]);
    dir.push(pack([4, 2, ...size, 2, 2, 2, 4, 4], [0x02014b50, 20, ...info, 0, 0, 0, 0, at]), n);
    out.push(h, n, b);
    at += h.length + n.length + b.length;
  }
  const len = dir.reduce((a, b) => a + b.length, 0);
  return [...out, ...dir, pack([4, 2, 2, 2, 2, 4, 4, 2], [0x06054b50, 0, 0, files.length, files.length, len, at, 0])];
}
export function workbook(sheets) {
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    P = 'http://schemas.openxmlformats.org/package/2006',
    M = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return new Blob(
    zip([
      [
        '[Content_Types].xml',
        `<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${M}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${M}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${M}.worksheet+xml"/>`).join('')}</Types>`,
      ],
      [
        '_rels/.rels',
        `<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ],
      [
        'xl/workbook.xml',
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((t, i) => `<sheet name="${x(t.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
      ],
      [
        'xl/_rels/workbook.xml.rels',
        `<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
      ],
      ['xl/styles.xml', stylesXml()],
      ...sheets.map((t, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(t)]),
    ]),
    { type: `${M}.sheet` },
  );
}
