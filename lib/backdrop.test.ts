import { describe, expect, it, vi } from "vitest";
import { closeOnBackdrop } from "@/lib/backdrop";

const backdrop = { name: "backdrop" };
const field = { name: "field" };

function gesture(pressOn: unknown, clickOn: unknown, onClose: () => void) {
  const props = closeOnBackdrop(onClose);
  props.onPointerDown({ target: pressOn, currentTarget: backdrop });
  props.onClick({ target: clickOn, currentTarget: backdrop });
}

describe("closeOnBackdrop", () => {
  it("closes on a click on the backdrop itself", () => {
    const onClose = vi.fn();
    gesture(backdrop, backdrop, onClose);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open when a text selection begun in a field is let go over the backdrop", () => {
    const onClose = vi.fn();
    gesture(field, backdrop, onClose);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open on a click inside the dialog", () => {
    const onClose = vi.fn();
    gesture(field, field, onClose);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a press left over from an earlier gesture does not count for the next click", () => {
    const onClose = vi.fn();
    gesture(backdrop, backdrop, onClose);
    closeOnBackdrop(onClose).onClick({ target: backdrop, currentTarget: backdrop });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does nothing while the dialog may not be closed", () => {
    const props = closeOnBackdrop(undefined);
    props.onPointerDown({ target: backdrop, currentTarget: backdrop });
    expect(() => props.onClick({ target: backdrop, currentTarget: backdrop })).not.toThrow();
  });
});
