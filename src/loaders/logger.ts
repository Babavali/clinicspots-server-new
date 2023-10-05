import { createLogger, format, transports, addColors } from "winston";
const { combine, timestamp, printf, json, colorize, errors } = format;
import DailyRotateFile from "winston-daily-rotate-file";

const logFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

const customLogLevels = {
  levels: {
    emerg: 0,
    alert: 1,
    crit: 2,
    error: 3,
    warn: 4,
    notice: 5,
    info: 6,
    debug: 7,
  },
  colors: {
    emerg: "bold red",
    alert: "bold red",
    crit: "bold red",
    error: "bold red",
    warn: "italic bold yellow",
    notice: "italic white",
    info: "italic green",
    debug: "italic white",
  },
};

const devLogger = createLogger({
  levels: customLogLevels.levels,
  level: "debug",
  format: combine(
    colorize(),
    timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    errors({ stack: true }),
    format.splat(),
    format.json(),
    logFormat
  ),
  transports: [
    new transports.Console(),
    //
    // - Write all logs with importance level of `error` or less to `error.log`
    // - Write all logs with importance level of `info` or less to `combined.log`
    //
    new DailyRotateFile({
      filename: "clead-%DATE%.error.log",
      datePattern: "YYYY-MM-DD",
      dirname: "logs",
      maxSize: "20m",
      maxFiles: "14d",
      level: "error",
    }),
    new DailyRotateFile({
      filename: "clead-%DATE%.combined.log",
      datePattern: "YYYY-MM-DD",
      dirname: "logs",
      maxSize: "20m",
      maxFiles: "14d",
    }),
  ],
});

const prodLogger = createLogger({
  levels: customLogLevels.levels,
  level: "info",
  format: combine(timestamp(), errors({ stack: true }), json()),
  transports: [
    new transports.Console(),
    //
    // - Write all logs with importance level of `error` or less to `error.log`
    // - Write all logs with importance level of `info` or less to `combined.log`
    //
    new DailyRotateFile({
      filename: "clead-%DATE%.error.log",
      datePattern: "YYYY-MM-DD",
      dirname: "logs",
      maxSize: "20m",
      maxFiles: "14d",
      level: "error",
    }),
    new DailyRotateFile({
      filename: "clead-%DATE%.combined.log",
      datePattern: "YYYY-MM-DD",
      dirname: "logs",
      maxSize: "20m",
      maxFiles: "14d",
    }),
  ],
});

addColors(customLogLevels.colors);

let logger = devLogger;

if (process.env.NODE_ENV === "production") {
  logger = prodLogger;
}

export default logger;
