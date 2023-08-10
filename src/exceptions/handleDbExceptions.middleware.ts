import DbException from "../exceptions/Db.exception";
import logger from "../loaders/logger";
import { isCustomException } from "../utils/responses.util";

export function handleDbException(error: any) {
  if (isCustomException(error)) {
    throw error;
  } else {
    logger.error(error);
    throw new DbException({ message: error?.message, error });
  }
}
