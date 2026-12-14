/** Whether the current screen holds edits that leaving it would lose. */
let unsaved = false;

export const setUnsaved = (value: boolean) => {
  unsaved = value;
};

export const hasUnsaved = () => unsaved;
