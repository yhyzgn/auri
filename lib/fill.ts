export function fillOtpInput(code: string): boolean {
  const visible = (input: HTMLInputElement) => {
    const style = getComputedStyle(input);
    return style.display !== 'none' && style.visibility !== 'hidden' && input.getClientRects().length > 0 && !input.matches(':disabled') && !input.readOnly;
  };
  const visibleInputs = [...document.querySelectorAll<HTMLInputElement>('input')].filter(input => /^(text|number|tel|password)$/.test(input.type) && visible(input));
  const inputs = visibleInputs.filter(input => !input.value || /^(\d{6}|\d{8})$/.test(input.value) || (input.maxLength === 1 && /^\d$/.test(input.value)));
  const described = visibleInputs.map(input => ({ input, text: [input.autocomplete, input.name, input.id, input.getAttribute('aria-label'), input.placeholder,
    ...[...input.labels ?? []].map(label => label.textContent)].filter(Boolean).join(' ').toLowerCase() }));
  const strongHinted = described.filter(({ text }) => /one-time-code|otp|2fa|mfa|verification|authenticator|security.?code|验证码|安全码|校验码|一次性密码|动态口令/.test(text)).map(({ input }) => input);
  const hinted = described.filter(({ input, text }) => strongHinted.includes(input) || /code|factor/.test(text)).map(({ input }) => input);
  if (hinted.some(input => !inputs.includes(input) || (input.maxLength !== 1 && input.maxLength >= 0 && input.maxLength < code.length))) return false;
  const ordinary = inputs.filter(input => input.type !== 'password' && !/username|email|current-password|new-password/.test(input.autocomplete));
  const numeric = ordinary.filter(input => input.inputMode === 'numeric' || input.type === 'number' || input.type === 'tel');
  const fits = (input: HTMLInputElement) => input.maxLength < 0 || input.maxLength >= code.length;
  const choose = (candidates: HTMLInputElement[]) => candidates.find(input => input.maxLength === code.length)
    ?? candidates.find(input => input.maxLength > code.length) ?? candidates.find(input => input.maxLength < 0);
  const setValue = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  };
  const fill = (input: HTMLInputElement) => {
    setValue(input, code);
    input.focus();
    return input.value === code;
  };
  const target = choose(strongHinted);
  if (target) return fill(target);

  const segmented = inputs.filter(input => input.maxLength === 1 && (ordinary.includes(input) || strongHinted.includes(input)));
  const hintedSegments = strongHinted.filter(input => segmented.includes(input));
  const active = ordinary.find(input => input === document.activeElement && fits(input));
  const ordinaryTarget = active ?? choose(hinted);
  if (!hintedSegments.length && ordinaryTarget) return fill(ordinaryTarget);
  const anchors = hintedSegments.length ? hintedSegments : segmented;
  for (const anchor of anchors) {
    let parent = anchor.parentElement;
    // shortcut: segments need a non-form container; widen only with reliable widget boundaries.
    while (parent && parent !== document.body && parent !== document.documentElement && parent.tagName !== 'FORM') {
      const group = [...parent.querySelectorAll<HTMLInputElement>('input')].filter(input => segmented.includes(input));
      if (group.length === code.length) {
        group.forEach((input, index) => setValue(input, code[index]!));
        group.at(-1)!.focus();
        return group.every((input, index) => input.value === code[index]);
      }
      parent = parent.parentElement;
    }
  }

  if (ordinaryTarget) return fill(ordinaryTarget);
  const fallback = ordinary.filter(fits);
  const numericTarget = choose(numeric);
  if (numericTarget) return fill(numericTarget);
  return fallback.length === 1 ? fill(fallback[0]!) : false;
}
