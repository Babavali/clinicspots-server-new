import { Client } from "@elastic/elasticsearch";
import config from "../config";

export const client = new Client({
  node: config.elastic_search.end_point,
  auth: {
    apiKey: config.elastic_search.api_key || "",
  },
  tls: {
    rejectUnauthorized: false,
  },
});
