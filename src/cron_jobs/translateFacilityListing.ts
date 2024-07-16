import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateFacilityListing } from "../utils/scripts/translateFacilityListing";

async function translateFacilityListingResponse() {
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
          (m) => m.MessageAttributes?.type.StringValue === "Facility Listing"
        ).length > 0
      ) {
        res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Facility Listing"
        );
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          const urlObj = JSON.parse(message.Body!);
          await translateFacilityListing(urlObj.url);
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

export default translateFacilityListingResponse;
