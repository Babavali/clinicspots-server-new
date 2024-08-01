import { container } from "../loaders/container";
import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateFacilityProfile } from "../utils/scripts/translateFacilityProfile";

async function translateFacilityProfileResponse() {
  const messageBroker = new TranslationMessageBroker();
  const utilityService = container.cradle.utilityService;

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
          (m) => m.MessageAttributes?.type.StringValue === "Facility Profile"
        ).length > 0
      ) {
        res.Messages = res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Facility Profile"
        );
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          const body = JSON.parse(message.Body!);
          utilityService.parseJSONFields(body);
          await translateFacilityProfile(body);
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

export default translateFacilityProfileResponse;
