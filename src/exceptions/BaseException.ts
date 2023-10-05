export abstract class BaseException extends Error {
  constructor(exceptionMessage: any) {
    super(exceptionMessage);
  }

  public abstract logException: boolean;
  protected abstract exceptionStack: string;
  protected abstract exceptionMessage: string;

  /**
   * Data to be sent in reponse
   */
  public abstract getResponseData(): { message: string };

  /**
   * Exception Stack
   */
  public abstract getExceptionStack(): any;

  /**
   * return exception code/name
   */
  public abstract getExceptionCode(): string;

  /**
   * return the responce status code
   */
  public abstract getStatusCode(): number;
}
