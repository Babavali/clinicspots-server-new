import { Request, Response } from "express";
import cors from "cors";
import { Application } from "express";
import bodyParser from "body-parser";
import { registerContainer } from "./container";
import errorHandler from "../middlewares/errorHandler";
import device from "express-device";
/**
 * !call this function before importing the router
 */
registerContainer();
import routes from "../routes";
import cls from "../plugins/cls";
import { NextFunction } from "connect";
import { isCelebrateError } from "celebrate";
import { ResponseStatus } from "../utils/responses.util";
import client from "prom-client"; // Prometheus client
function errorHandling(
  err: any,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (err?.details?.get("body")) {
    const {
      details: [errorDetails],
    } = err?.details?.get("body");
    if (isCelebrateError(err)) {
      return res.status(ResponseStatus.BAD_REQUEST).json({
        success: false,
        data: { message: errorDetails?.message },
        meta: {
          errorCode: "E_VALIDATION",
        },
      });
    }
    return next(err);
  }
  return next(err);
}

export default ({ app }: { app: Application }) => {
  /*
   * Enable Cross Origin Resource Sharing to all origins by default
   */
  // let allowedOrigins = [
  //   "http://localhost:*", // Allow all localhost ports
  //   "https://*.clinicspots.com", // Allow any subdomain under clinicspots.com
  //   "https://clinicspots.com", // Allow any subdomain under clinicspots.com
  //   "https://*.dev.clinicspots.com", // Allow any subdomain under dev.clinicspots.com
  //   "https://*.api.clinicspots.com", // Allow any subdomain under api.clinicspots.com
  //   "https://*.app.clinicspots.com", // Allow any subdomain under app.clinicspots.com
  // ];

  // app.use(
  //   cors({
  //     credentials: true,
  //     origin: function (origin, callback) {
  //       // allow requests with no origin
  //       // (like mobile apps or curl requests)
  //       if (!origin) return callback(null, true);
  //       if (!allowedOrigins.includes(origin)) {
  //         const msg =
  //           "The CORS policy for this site does not " +
  //           "allow access from the specified Origin.";
  //         return callback(new Error(msg), false);
  //       }
  //       return callback(null, true);
  //     },
  //   })
  // );
  app.use(
    cors({
      credentials: true,
      origin: "*",
    })
  );

  // Middleware that transforms the raw string of req.body into json
  app.use(bodyParser.json());
  app.use(device.capture());
  client.collectDefaultMetrics();

  app.get("/metrics", async (_req, res) => {
    try {
      res.set("Content-Type", client.register.contentType);
      res.end(await client.register.metrics());
    } catch (ex) {
      res.status(500).end(ex);
    }
  });

  // Helps set request scoped properties or methods.
  // Every request has it's own scoped preventing cross request population of values.
  app.use(cls.middleware);

  // Add the middleware, passing it your Awilix container.
  // This will attach a scoped container on the context.

  // Load all the routes
  app.use(routes);

  /** Celebrate Error handler */
  app.use(errorHandling);

  /**
   * Triggered by the package "express-async-errors"
   * whenever, ANY exception occurs while handling the request.
   */

  app.use(errorHandler);
};
