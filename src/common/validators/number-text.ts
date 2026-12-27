/** Persian and Arabic digits to ASCII, without spaces or invisible direction marks. */
export const normalizeNumberText = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[\s\u200e\u200f\u061c]/g, '')
    : value;
