import dotenv from "dotenv";

const envFound = dotenv.config();

// Set the NODE_ENV to 'development' by default
process.env.NODE_ENV = process.env.NODE_ENV || "development";

if (envFound.error) {
  // This error should crash whole process
  throw new Error("⚠️  Couldn't find .env file  ⚠️");
}

export default {
  port: parseInt(process.env.APP_PORT!, 10),
  env: { node_env: process.env.NODE_ENV },

  app: {
    key: process.env.APP_KEY,
    backend_host: process.env.BACKEND_HOST,
  },

  email: {
    driver: process.env.MAIL_DRIVER,
    host: process.env.MAIL_HOST,
    port: process.env.MAIL_PORT,
    username: process.env.MAIL_USERNAME,
    password: process.env.MAIL_PASSWORD,
  },

  gallabox: {
    api_key: process.env.GALLABOX_API_KEY,
    api_secret: process.env.GALLABOX_API_SECRET,
    account_id: process.env.GALLABOX_ACCOUNT_ID,
    url: process.env.GALLABOX_URL,
    whatsapp_channel_id: process.env.GALLABOX_WHATSAPP_CHANNEL_ID,
  },

  logs: {
    level: process.env.LOG_LEVEL || 0,
  },

  api: {
    prefix: "/api/site",
  },

  database: {
    connection: process.env.DB_CONNECTION,
    host: process.env.MYSQL_HOST,
    port: parseInt(process.env.MYSQL_PORT!, 10),
    database: process.env.MYSQL_DATABASE,
    username: process.env.MYSQL_USERNAME,
    password: process.env.MYSQL_PASSWORD,
  },
  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT!, 10),
  },
  algolia: {
    appId: process.env.ALGOLIA_APP_ID,
    searchKey: process.env.ALGOLIA_SEARCH_API,
  },

  enterprise_search: {
    url: process.env.ENTERPRISE_SEARCH_URL,
    api_key: process.env.ENTERPRISE_SEARCH_API_KEY,
  },

  clead_backend_url: process.env.CLEAD_BACKEND_URL,
  apollo: {
    base_url: process.env.APOLLO_BASE_URL,
    x_auth_token: process.env.APOLLO_X_AUTH_TOKEN,
  },

  sqs: {
    queue_url: process.env.SQS_QUEUE_URL,
    redis_url: process.env.REDIS_QUEUE_URL,
    translation_queue_url: process.env.TRANSLATION_SQS_QUEUE_URL,
  },

  whatsapp: {
    access_token: process.env.YOUR_FACEBOOK_ACCESS_TOKEN,
    template: process.env.WHATSAPP_TEMPLATE,
    phone_number_id: process.env.WHATSAPP_PHONE_NUMBER_ID,
  },

  google_geocoding_api: process.env.GOOGLE_GEOCODING_API,

  review_microservice_base_url: process.env.REVIEW_MICROSERVICE_BASE_URL,

  msg91: {
    authKey: process.env.MSG91_AUTH_KEY,
  },

  elastic_search: {
    end_point: process.env.ELASTIC_SEARCH_END_POINT,
    api_key: process.env.ELASTIC_SEARCH_API_KEY,
    url: process.env.ELASTICSEARCH_MICROSERVICE_URL,
  },
};
