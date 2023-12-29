import { Request } from "express";
import { Page } from "../entity";

export type LooseObject = {
  [key: string]: any;
};

export type CustomRequest = Request & {
  siteUrl: string;
  page: Page | undefined;
  xPublicUrl: string;
  previousurl: string;
};

export type FilteringObj = {
  gender?: string;
  experience?: string;
  rating?: string;
  answer_count?: string;
  sort?: string;
  date?: string;
};
