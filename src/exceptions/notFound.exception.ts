import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_NOT_FOUND";

class NotFound extends BaseException {
  protected exceptionStack;
  protected exceptionMessage;
  public logException = false;

  constructor(exceptionData: { message: string; stack?: string | undefined }) {
    super(exceptionData.message);
    this.exceptionStack = exceptionData.stack;
    this.exceptionMessage = exceptionData.message;
  }

  public getExceptionStack() {
    return this.exceptionStack;
  }

  public getResponseData() {
    return { message: this.exceptionMessage };
  }

  public getExceptionCode() {
    return exceptionCode;
  }

  public getStatusCode() {
    return ResponseStatus.NOT_FOUND;
  }
}
export default NotFound;
