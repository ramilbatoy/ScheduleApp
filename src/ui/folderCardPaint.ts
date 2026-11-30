/** Folder-card chrome. Priority and task-status colors are not part of this set. */
export type FolderChrome = {
  card: string;
  tab: string;
  icon: string;
  iconSoft: string;
  title: string;
  muted: string;
  progress: string;
  progressTrack: string;
  paper: string;
  paperEdge: string;
};

export function folderChrome(scheme: 'light' | 'dark'): FolderChrome {
  if (scheme === 'dark') {
    return {
      card: '#222A44',
      tab: '#3A4274',
      icon: '#A5A6FF',
      iconSoft: 'rgba(165, 166, 255, 0.16)',
      title: '#EEF0FF',
      muted: '#B7B9D6',
      progress: '#8E8AC8',
      progressTrack: '#343B62',
      paper: '#2C3458',
      paperEdge: '#1A2036',
    };
  }
  return {
    card: '#EEF0FF',
    tab: '#DAD9FF',
    icon: '#4F46E5',
    iconSoft: 'rgba(79, 70, 229, 0.12)',
    title: '#171B2D',
    muted: '#5C6280',
    progress: '#A7A4E6',
    progressTrack: '#D5D4F2',
    paper: '#F7F8FF',
    paperEdge: '#E4E6F8',
  };
}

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
