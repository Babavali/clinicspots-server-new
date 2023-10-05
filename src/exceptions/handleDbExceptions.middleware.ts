import DbException from "../exceptions/Db.exception";
import { isCustomException } from "../utils/responses.util";

export function handleDbException(error: Error) {
  if (isCustomException(error)) {
    throw error;
  }

  throw new DbException({ message: error?.message, stack: error?.stack });
}
