import DbException from "../exceptions/Db.exception";
import { isCustomException } from "../utils/responses.util";

export function handleDbException(error: any) {
  if (isCustomException(error)) {
    throw error;
  } else {
    throw new DbException({ message: error?.message, error });
  }
}
