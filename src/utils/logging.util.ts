import logger from "../loaders/logger";

export function logCacheHit(entity: string, functionName: string) {    
  logger.debug(`[${entity.toUpperCase()}] Cache Hit <${functionName}>`);
}

export function logCacheMiss(entity: string, functionName: string) {
  logger.debug(`[${entity.toUpperCase}] Cache Miss <${functionName}>`);
}
