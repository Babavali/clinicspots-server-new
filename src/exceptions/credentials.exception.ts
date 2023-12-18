import { ResponseStatus } from "../utils/responses.util";
import { BaseException } from "./BaseException";

const exceptionCode = "E_CREDENTIALS_ERROR";

class CredentialException extends BaseException {
  protected exceptionStack: string;
  protected exceptionMessage: string;
  protected exceptionData: any;
  public logException = true;

  constructor(exceptionData: any) {
    super(exceptionData.message);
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
