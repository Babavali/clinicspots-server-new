import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_BAD_REQUEST";

class BadRequestException extends BaseException {
  protected exceptionData: any;
  public logException = false;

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
    return ResponseStatus.BAD_REQUEST;
  }
}
export default BadRequestException;
