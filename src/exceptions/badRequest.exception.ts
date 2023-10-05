import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_BAD_REQUEST";

class BadRequestException extends BaseException {
  protected exceptionStack;
  protected exceptionMessage;
  public logException = false;

  constructor(exceptionData: { message: string; stack?: string | undefined }) {
    super(exceptionData.message);
    this.exceptionStack = exceptionData.stack;
    this.exceptionMessage = exceptionData.message;
  }

  public getExceptionStack(): string | undefined {
    return this.exceptionStack;
  }

  public getResponseData(): { message: string } {
    return { message: this.exceptionMessage };
  }

  public getExceptionCode(): string {
    return exceptionCode;
  }

  public getStatusCode(): number {
    return ResponseStatus.BAD_REQUEST;
  }
}
export default BadRequestException;
