// A modal's backdrop closes it on a click - but only a click that also began on the backdrop.
//
// Selecting text in a field by dragging the mouse and letting go outside the dialog is one press on
// the field and one release on the backdrop; the browser then sends the `click` to what the two have
// in common, which is the backdrop itself. With a plain `onClick={onClose}` that closed the form and
// everything typed into it was gone. `stopPropagation` on the dialog doesn't help: the click never
// passes through the dialog.
//
// Spread it on the backdrop element: `<div className="fixed inset-0 ..." {...closeOnBackdrop(onClose)}>`.
// There is one pointer to press with, so where the press began is one module-level fact.
type Press = { target: unknown; currentTarget: unknown };

let pressedOn: unknown = null;

export function closeOnBackdrop(onClose: (() => void) | undefined) {
  return {
    onPointerDown: (e: Press) => {
      pressedOn = e.target;
    },
    onClick: (e: Press) => {
      const began = pressedOn;
      pressedOn = null;
      if (e.target === e.currentTarget && began === e.currentTarget) onClose?.();
    },
  };
}
