import { container } from "../loaders/container";
import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateDoctorProfile } from "../utils/scripts/translateDoctorProfile";

async function translateDoctorProfileResponse() {
  const messageBroker = new TranslationMessageBroker();
  const utilityService = container.cradle.utilityService;

  try {
    while (true) {
      const res = await (await messageBroker.receiveMessage()).promise();
      logger.info("Fetched messages from SQS", res);

      if (!res.Messages || res.Messages.length === 0) {
        logger.info("No more messages available");
        break;
      }

      // Log raw messages to verify structure
      res.Messages.forEach((message) => {
        console.log("Raw message:", message);
      });

      const doctorProfileMessages = res.Messages.filter(
        (m) => m.MessageAttributes?.type?.StringValue === "Doctor Profile"
      );

      if (doctorProfileMessages.length === 0) {
        logger.info("No 'Doctor Profile' messages found");
        break;
      }

      for (const message of doctorProfileMessages) {
        const body = JSON.parse(message.Body!);
        utilityService.parseJSONFields(body);
        await translateDoctorProfile(body);
        try {
          await messageBroker.deleteMessage(message.ReceiptHandle);
          logger.info(`Message deleted: ${message.MessageId}`);
        } catch (err) {
          logger.error(`ERROR deleting message: ${err}`);
        }
      }
    }
  } catch (err) {
    logger.error(`ERROR fetching messages: ${err}`);
  }
}

export default translateDoctorProfileResponse;
