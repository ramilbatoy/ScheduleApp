/** Light-grey folder body (Antu folder-grey). Dark ink stays readable on the pale card in either theme. */
export const FOLDER_CARD_INK = {
  text: '#1C2430',
  muted: '#3E4856',
  track: '#D0D5DE',
} as const;

export function folderCardPaint(completed: boolean) {
  return {
    backgroundColor: completed ? '#D7DBE3' : '#E6E8EE',
    borderColor: '#C5CAD3',
    tab: '#C5CAD3',
    ink: FOLDER_CARD_INK,
  };
}
