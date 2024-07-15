import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateDoctorListing } from "../utils/scripts/translateDoctorListing";

async function translateDoctorListingResponse() {
  const messageBroker = new TranslationMessageBroker();

  try {
    while (true) {
      const res = await (await messageBroker.receiveMessage()).promise();
      if (!res.Messages || res.Messages.length === 0) {
        break; // Exit loop if no more messages are available
      }
      if (
        res.Messages &&
        res.Messages.length > 0 &&
        res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Doctor Listing"
        ).length > 0
      ) {
        res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Doctor Listing"
        );
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          const urlObj = JSON.parse(message.Body!);
          await translateDoctorListing(urlObj.url);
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
    logger.error(`ERROR : ${err}`);
  }
}

export default translateDoctorListingResponse;
