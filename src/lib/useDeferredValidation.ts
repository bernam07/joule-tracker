"use client";

import { useEffect, type RefObject } from "react";

/**
 * Sincroniza aria-invalid e aria-describedby com :user-invalid (e fallback em browsers antigos)
 * seguindo as práticas de validação diferida após interação.
 */
export function useDeferredValidation(formRef: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const supportsUserInvalid =
      typeof CSS !== "undefined" && CSS.supports("selector(:user-invalid)");
    const dirtyState = new WeakMap<
      Element,
      { hasInteracted: boolean; hasBlurred: boolean }
    >();

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    };

    const syncControl = (el: EventTarget | null, forceShow = false) => {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
        return;
      }

      if (supportsUserInvalid) {
        const invalid = el.matches(":user-invalid");
        el.setAttribute("aria-invalid", invalid ? "true" : "false");
        linkError(el, invalid);
        return;
      }

      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      if (!forceShow && !(state.hasInteracted && state.hasBlurred)) return;

      const isValid = el.validity.valid;
      el.classList.toggle("user-invalid-fallback", !isValid);
      el.setAttribute("aria-invalid", isValid ? "false" : "true");
      linkError(el, !isValid);
    };

    form.querySelectorAll("input, select, textarea").forEach((el) => {
      if (!el.hasAttribute("aria-invalid")) {
        el.setAttribute("aria-invalid", "false");
      }
    });

    const onBlur = (e: Event) => {
      const target = e.target as Element;
      const state = dirtyState.get(target) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(target, state);
      syncControl(target);
    };

    const onInput = (e: Event) => {
      const target = e.target as Element;
      const state = dirtyState.get(target) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(target, state);
      syncControl(target);
    };

    const onInvalid = (e: Event) => {
      const target = e.target as Element;
      dirtyState.set(target, { hasInteracted: true, hasBlurred: true });
      syncControl(target, true);
    };

    const onReset = () => {
      setTimeout(() => {
        form.querySelectorAll("input, select, textarea").forEach((el) => {
          el.classList.remove("user-invalid-fallback");
          el.setAttribute("aria-invalid", "false");
          if (el instanceof HTMLElement) linkError(el, false);
        });
      });
    };

    form.addEventListener("blur", onBlur, true);
    form.addEventListener("input", onInput);
    form.addEventListener("change", onInput);
    form.addEventListener("invalid", onInvalid, true);
    form.addEventListener("reset", onReset);

    return () => {
      form.removeEventListener("blur", onBlur, true);
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onInput);
      form.removeEventListener("invalid", onInvalid, true);
      form.removeEventListener("reset", onReset);
    };
  }, [formRef]);
}
