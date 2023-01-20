export abstract class BaseException extends Error {
  constructor(message: string, exceptionData = null) {
    super(message);
    this.exceptionData = exceptionData;
  }

  protected exceptionData: any;

  /**
   * Data to be sent in reponse
   */
  public abstract getResponseData(): any;

  /**
   * return exception code/name
   */
  public abstract getExceptionCode(): string;

  /**
   * return the responce status code
   */
  public abstract getStatusCode(): number;
}
