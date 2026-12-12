const controlSelector =
  'button, input, textarea, select, summary, [role="button"], [role="combobox"], [role="tab"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"]';

function visible(element: Element) {
  return (
    !element.closest("[hidden], [inert], [aria-hidden=true]") &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === "visible"
  );
}

function controlLabel(element: HTMLElement) {
  const labelledBy = element.getAttribute("aria-labelledby")?.split(/\s+/);
  const labels =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
      ? Array.from(element.labels ?? [], (label) => label.textContent).join(" ")
      : "";
  return (
    element.getAttribute("aria-label") ||
    labelledBy
      ?.map((id) => document.getElementById(id)?.textContent)
      .join(" ")
      .trim() ||
    labels ||
    element.getAttribute("title") ||
    element.getAttribute("placeholder") ||
    element.textContent ||
    element.getAttribute("name") ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function describe(element: HTMLElement) {
  if (element.closest("a[href]")) return null;
  const label = controlLabel(element);
  if (element.matches('input[type="file"]')) {
    const input = element as HTMLInputElement;
    if (!input.parentElement || !visible(input.parentElement)) return null;
    return {
      action: "attach",
      label: label || "ファイル",
      accept: input.accept,
    } as const;
  }
  if (!visible(element)) return null;
  if (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement ||
    (element instanceof HTMLInputElement &&
      ["text", "number", "range", "search"].includes(element.type))
  ) {
    return {
      action: "fill",
      label,
      value: element.value.slice(0, 700),
      ...(element instanceof HTMLSelectElement
        ? {
            options: Array.from(element.options, ({ value, text }) => ({
              value,
              text,
            })).slice(0, 40),
          }
        : {}),
    } as const;
  }
  if (
    !label ||
    element.querySelector('input[type="file"]') ||
    /削除|消去|新しいチャット|ダウンロード|ログアウト|ファイルを選|カメラで撮影|録音する/.test(
      label,
    )
  )
    return null;
  if (
    element instanceof HTMLInputElement &&
    !["radio", "checkbox", "button", "submit"].includes(element.type)
  )
    return null;
  return {
    action: "click",
    label,
    role: element.getAttribute("role") ?? undefined,
    selected:
      element.getAttribute("aria-selected") ??
      element.getAttribute("aria-pressed") ??
      undefined,
    expanded: element.getAttribute("aria-expanded") ?? undefined,
  } as const;
}

function disabled(element: HTMLElement) {
  return element.matches(":disabled, [aria-disabled=true], [readonly]");
}

function accepts(input: HTMLInputElement, file: File) {
  if (!input.accept) return true;
  return input.accept
    .toLowerCase()
    .split(",")
    .some((pattern) => {
      const accept = pattern.trim();
      if (accept.startsWith("."))
        return file.name.toLowerCase().endsWith(accept);
      if (accept.endsWith("/*"))
        return file.type.startsWith(accept.slice(0, -1));
      return file.type === accept;
    });
}

function setFile(input: HTMLInputElement, file: File) {
  if (!accepts(input, file))
    throw new Error("この入力欄はこのファイル形式に対応していません。");
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const nextFrame = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, 0));

export class BrowserPage {
  private readonly refs = new WeakMap<HTMLElement, string>();
  private readonly controls = new Map<string, HTMLElement>();
  private nextId = 1;
  private inspectedView: string | undefined;

  constructor(readonly path: string) {}

  private root() {
    const root = document.getElementById("agent-page");
    if (
      !root ||
      window.location.pathname !== this.path ||
      this.path === "/models"
    ) {
      throw new Error("操作するデモを開いた状態で依頼してください。");
    }
    return root;
  }

  private view(root: HTMLElement) {
    return Array.from(
      root.querySelectorAll<HTMLElement>('[role="tab"][aria-selected=true]'),
      controlLabel,
    ).join("|");
  }

  private elements(root: HTMLElement) {
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>(controlSelector),
    );
    for (const select of root.querySelectorAll(
      '[role="combobox"][aria-expanded=true][aria-controls]',
    )) {
      const id = select.getAttribute("aria-controls");
      const popup = id && document.getElementById(id);
      if (
        popup &&
        popup.getAttribute("role") === "listbox" &&
        !root.contains(popup)
      ) {
        controls.push(
          ...popup.querySelectorAll<HTMLElement>('[role="option"]'),
        );
      }
    }
    return controls;
  }

  async inspect(
    wait: boolean,
    signal: AbortSignal,
    onWaiting: (label: string | null) => void,
  ) {
    const start = performance.now();
    let busy = false;
    let reportedWait = false;
    do {
      signal.throwIfAborted();
      const progress = [
        ...this.root().querySelectorAll(
          '[role="progressbar"], [aria-busy=true]',
        ),
      ].find(visible);
      busy = Boolean(progress);
      if (!wait || !busy || performance.now() - start >= 45_000) break;
      if (!reportedWait) {
        onWaiting(progress?.getAttribute("aria-label") ?? null);
        reportedWait = true;
      }
      await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
    } while (busy);

    const root = this.root();
    this.inspectedView = this.view(root);
    this.controls.clear();
    const controls = this.elements(root).flatMap((element) => {
      const info = describe(element);
      if (!info) return [];
      let ref = this.refs.get(element);
      if (!ref) {
        ref = `e${this.nextId++}`;
        this.refs.set(element, ref);
      }
      this.controls.set(ref, element);
      return [{ ref, ...info, disabled: disabled(element) || undefined }];
    });
    // biome-ignore lint/performance/useDomNodeTextContent: The browser snapshot uses rendered text, including line breaks and visibility.
    const text = root.innerText.trim();
    return {
      page: this.path,
      working: busy,
      visible_text:
        text.length > 5800
          ? `${text.slice(0, 1800)}\n…\n${text.slice(-3800)}`
          : text,
      controls: controls.slice(0, 100),
    };
  }

  async operate(
    action: string,
    ref: string,
    value: string | undefined,
    file: File | undefined,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    const root = this.root();
    const element = this.controls.get(ref);
    const info = element && describe(element);
    if (
      !element ||
      !info ||
      !this.elements(root).includes(element) ||
      this.inspectedView !== this.view(root) ||
      disabled(element)
    ) {
      throw new Error(
        "操作欄が変わったか無効です。現在の画面を確認してください。",
      );
    }
    if (action !== info.action)
      throw new Error("入力欄に合う操作を指定してください。");

    if (
      action === "fill" &&
      typeof value === "string" &&
      value.length <= 32_000
    ) {
      const prototype =
        element instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : element instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (!setter) throw new Error("この入力欄を変更できません。");
      setter.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (
      action === "attach" &&
      element instanceof HTMLInputElement &&
      file
    ) {
      setFile(element, file);
    } else if (action === "click") {
      if (element.getAttribute("role") === "combobox") {
        element.dispatchEvent(
          new MouseEvent("mousedown", {
            bubbles: true,
            cancelable: true,
            button: 0,
            view: window,
          }),
        );
      } else {
        element.click();
      }
    } else {
      throw new Error("操作に必要な値を指定してください。");
    }
    await nextFrame();
    return { action, label: info.label };
  }

  attach(file: File) {
    const inputs = this.elements(this.root()).filter(
      (input): input is HTMLInputElement =>
        input instanceof HTMLInputElement &&
        input.type === "file" &&
        describe(input) !== null &&
        !disabled(input) &&
        accepts(input, file),
    );
    if (inputs.length !== 1) {
      throw new Error(
        inputs.length
          ? "添付先が複数あります。エージェントに入力欄を指定してください。"
          : "対応するファイル入力がある画面を開いてください。",
      );
    }
    setFile(inputs[0], file);
  }
}
