export class QaError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'QaError';
    this.details = details;
    this.code = details.code ?? 'qa-error';
  }
}

export class SelectorError extends QaError {
  constructor(message, details = {}) {
    super(message, details);
    this.name = 'SelectorError';
    this.code = details.code ?? 'selector-error';
  }
}
