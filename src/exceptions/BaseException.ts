export abstract class BaseException extends Error {
  constructor(exceptionCode: string, exceptionData: any) {
    if (typeof exceptionData === "string") {
      super(exceptionData);
      this.exceptionData = { message: exceptionData };
    } else {
      super(
        exceptionData?.message ??
          `${exceptionCode} <MESSAGE NOT PROVIDED FOR THIS ERROR>`
      );
      this.exceptionData = exceptionData;
    }
  }

  protected exceptionData: any;

  public logException: boolean;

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
