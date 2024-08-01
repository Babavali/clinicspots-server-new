import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateDoctorProfile } from "../utils/scripts/translateDoctorProfile";

async function translateDoctorProfileResponse() {
  const messageBroker = new TranslationMessageBroker();

  try {
    while (true) {
      const res = await (await messageBroker.receiveMessage()).promise();
      logger.info("Fetched messages from SQS", res);

      if (!res.Messages || res.Messages.length === 0) {
        logger.info("No more messages available");
        break;
      }
      if (
        res.Messages &&
        res.Messages.length > 0 &&
        res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Doctor Profile"
        ).length > 0
      ) {
        res.Messages = res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Doctor Profile"
        );
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          const body = JSON.parse(message.Body!);
          await translateDoctorProfile(body);
          try {
            if (message)
              await messageBroker.deleteMessage(message.ReceiptHandle);
          } catch (err) {
            logger.error(`ERROR deleting message: ${err}`);
          }
        }
      }
    }
  } catch (err) {
    logger.error(`ERROR fetching messages: ${err}`);
  }
}

export default translateDoctorProfileResponse;
