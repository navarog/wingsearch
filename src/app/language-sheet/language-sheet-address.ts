/**
 * Where the site serves the workbook of a language's texts, and what a saved one is called.
 *
 * scripts/i18n/sheets.mjs makes the workbooks when the site is built, one for every language of the
 * list but English, into this folder of the built site. The file imports nothing, so that the data
 * tests read it as it is.
 */

/** The folder of the built site that holds the workbooks. */
export const SHEETS_FOLDER = 'translations'

/** The address of a language's workbook from the site's own folder, which `<base href>` names. */
export const sheetAddress = (language: string): string => `${SHEETS_FOLDER}/${encodeURIComponent(language)}.xlsx`

/** The name of the file a reader saves: it says where the file is from. */
export const sheetFileName = (language: string): string => `wingsearch-${language}.xlsx`

/** What kind of file a workbook is, for the browser that saves it. */
export const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Whether what a server answered is a workbook. A workbook is a zip, and a zip begins with these
 * four bytes; a page that a server answers in the place of a file it does not have begins otherwise.
 */
export const isWorkbook = (bytes: ArrayBuffer): boolean => {
  const start = new Uint8Array(bytes.slice(0, 4))
  return start.length === 4 && start[0] === 0x50 && start[1] === 0x4b && start[2] === 0x03 && start[3] === 0x04
}
