import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_INTERNAL_ERROR";

class InternalException extends BaseException {
  protected exceptionData: any;
  public logException = true;

  constructor(exceptionData: any) {
    super(exceptionCode, exceptionData);
  }

  public getResponseData(): { data: any } {
    return this.exceptionData;
  }

  public getExceptionCode(): string {
    return exceptionCode;
  }

  public getStatusCode(): number {
    return ResponseStatus.INTERNAL_SERVER_ERROR;
  }
}

export default InternalException;
