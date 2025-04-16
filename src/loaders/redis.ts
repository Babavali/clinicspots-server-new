import "reflect-metadata";
import _ from "lodash";
import Logger from "./logger";
import config from "../config";
import * as redis from "redis";
import { container } from "../loaders/container";

// const doctorService = container.resolve("doctorService");
// const doctorService = container.cradle.doctorService;

let doctorService: any; // Declare without initialization
setImmediate(() => {
  doctorService = container.cradle.doctorService; // ✅ Assign asynchronously after DI is registered
});

const RedisClient = redis.createClient({
  url: `redis://${config.redis.host}:${config.redis.port}`,
  socket: {
    connectTimeout: 60000, // 60 seconds
    reconnectStrategy: (retries) => {
      // Maximum retry delay is 5 seconds
      return Math.min(retries * 100, 5000);
    }
  }
});

RedisClient.connect();
RedisClient.on("connect", () => Logger.info("💣 Redis connected!")).on(
  "error",
  (error: any) => Logger.error(`ERROR CONNECTING WITH REDIS => `, error)
);
export const redisClient = RedisClient;

// ✅ Separate Redis client for subscriptions
const RedisSubscriber = redis.createClient({
  url: `redis://${config.redis.host}:${config.redis.port}`,
  socket: {
    connectTimeout: 60000, // 60 seconds
    reconnectStrategy: (retries) => {
      // Maximum retry delay is 5 seconds
      return Math.min(retries * 100, 5000);
    }
  }
});

RedisSubscriber.connect();
RedisSubscriber.on("connect", () => Logger.info("📢 Redis Subscriber connected!"))
  .on("error", (error: any) => Logger.error(`ERROR CONNECTING WITH REDIS SUBSCRIBER => `, error));

// ✅ Subscribe using a separate Redis client
RedisSubscriber.subscribe("doctorUpdates", async (message) => {
  try {
    const { doctorId } = JSON.parse(message);

    // ✅ Fetch facility IDs, facility slugs, and doctor slug dynamically
    const { facilityIds, facilitySlugs, doctorSlug } = await doctorService.fetchSlugsForDoctor(doctorId);

   // ✅ Ensure values are not undefined before using them in cache keys
    // const safeDoctorSlug = doctorSlug ?? "unknown";
    const safeFacilityIds = facilityIds.filter(id => id !== undefined && id !== null);
    const safeFacilitySlugs = facilitySlugs.filter(slug => slug !== undefined && slug !== null);

    const cacheKeysToDelete = [
      `doctor:${doctorId}`,
      `DOCTOR_PROFILE:BY_ID:${doctorId}`,
      `DOCTOR_PROFILE:BY_ID:${doctorId}:reviewLimit#10`,
      `AUTOMATED_FAQS:DOCTOR_ID#${doctorId}`,
      `DOCTOR_ANSWERS:DOCTOR_ID#${doctorId}:LIMIT#10`,
      `PROFILE_VIEWS:ENTITY_ID#${doctorId}:ENTITY_TYPE#DOCTOR:VIEW_TYPE#VIEW:X_PUBLIC_URL#/doctor/${doctorSlug}`,
    
      // ✅ Add these missing keys
      `DOCTOR_PROFILE:DOCTOR_SLUG:${doctorSlug}`, // Basic doctor details
      // `DOCTOR_PROFILE:DOCTOR_SLUG:${doctorSlug}:X_PUBLIC_URL#${xPublicUrl}:DEVICE_TYPE#${deviceType}`, // Full doctor profile
      `DOCTOR_PROFILE:DOCTOR_SLUG:${doctorSlug}:X_PUBLIC_URL#/doctor/${doctorSlug}:DEVICE_TYPE#phone:REVIEW_LIMIT#10`, // Full doctor profile
    ];



    // Facility Slug-based cache invalidation
    safeFacilitySlugs.forEach(slug => {
      cacheKeysToDelete.push(`DOCTOR_FACILITES:FACILITY_SLUGS:${slug}`);
      cacheKeysToDelete.push(`FACILITY_DATA:FACILITY_SLUG:${slug}`);
    });

    // Facility ID-based cache invalidation
    safeFacilityIds.forEach(id => {
      cacheKeysToDelete.push(`FACILITY_RATINGS:FACILITY_ID#${id}`);
    });

    // Log cache deletion keys
    // console.log("🗑 Cache keys to delete:", cacheKeysToDelete);

    // Execute cache deletion
    for (const key of cacheKeysToDelete) {
      const result = await redisClient.del(key);
      console.log(`🗑 Cache invalidated for doctor ID: ${doctorId}, Key: ${key}, Deleted: ${result}`);
    }
  } catch (err) {
    console.error(`❌ Failed to invalidate cache:`, err);
  }
});



export const redisSubscriber = RedisSubscriber;