import { NextFunction, Request, Response } from "express";
import { container } from "../loaders/container";
const userRepository = container.cradle.userRepository;
export default async function (
  req: Request,
  res: Response,
  next: NextFunction
) {
  // request type creating issue for header
  const userId = req.body.user_id;

  // return res.send("456");
  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Access denied. User Id not provided or User Not Logged In.",
    });
  }

  let user;
  try {
    if (userId) {
      user = await userRepository.findUserById(userId);
    }
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid userId.",
    });
  }

  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Authentication failed.",
    });
  }
  //@ts-ignore
  req.user = user;
  next();
}
