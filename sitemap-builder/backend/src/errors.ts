// Custom error classes for SiteMap Builder

export class ConfigError extends Error {
  public readonly code: string = 'CONFIG_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
    Object.setPrototypeOf(this, ConfigError.prototype);
  }
}

export class LoginTimeoutError extends Error {
  public readonly code: string = 'LOGIN_TIMEOUT';
  constructor(message: string) {
    super(message);
    this.name = 'LoginTimeoutError';
    Object.setPrototypeOf(this, LoginTimeoutError.prototype);
  }
}

export class LoginStepError extends Error {
  public readonly code: string = 'LOGIN_STEP_ERROR';
  public readonly stepIndex: number;
  public readonly selector: string | undefined;
  constructor(message: string, stepIndex: number, selector?: string) {
    super(message);
    this.name = 'LoginStepError';
    this.stepIndex = stepIndex;
    this.selector = selector;
    Object.setPrototypeOf(this, LoginStepError.prototype);
  }
}

export class LoginVerificationError extends Error {
  public readonly code: string = 'LOGIN_VERIFICATION_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'LoginVerificationError';
    Object.setPrototypeOf(this, LoginVerificationError.prototype);
  }
}

export class CrawlError extends Error {
  public readonly code: string = 'CRAWL_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'CrawlError';
    Object.setPrototypeOf(this, CrawlError.prototype);
  }
}

export class StorageError extends Error {
  public readonly code: string = 'STORAGE_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
    Object.setPrototypeOf(this, StorageError.prototype);
  }
}

export class LLMError extends Error {
  public readonly code: string = 'LLM_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'LLMError';
    Object.setPrototypeOf(this, LLMError.prototype);
  }
}

export class ExportError extends Error {
  public readonly code: string = 'EXPORT_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
    Object.setPrototypeOf(this, ExportError.prototype);
  }
}
