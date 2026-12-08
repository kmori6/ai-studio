import type { KeyboardEvent } from "react";

export function submitOnEnter(event: KeyboardEvent<HTMLElement>) {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    !(event.target instanceof HTMLTextAreaElement)
  ) {
    return;
  }
  event.preventDefault();
  if (!event.repeat) event.target.form?.requestSubmit();
}
