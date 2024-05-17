import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_CREDENTIALS_ERROR";

class CredentialException extends BaseException {
  public logException = true;
  protected exceptionStack;
  protected exceptionMessage;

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
    return ResponseStatus.FORBIDDEN;
  }
}
export default CredentialException;
