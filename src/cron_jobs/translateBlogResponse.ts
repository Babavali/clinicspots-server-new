import { container } from "../loaders/container";
import logger from "../loaders/logger";
import TranslationMessageBroker from "../loaders/translationMessageBroker";
import { translateBlogs } from "../utils/scripts/translateBlogs";

async function translateBlogResponse() {
  const utilityService = container.cradle.utilityService;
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
          (m) => m.MessageAttributes?.type.StringValue === "Blog"
        ).length > 0
      ) {
        res.Messages.filter(
          (m) => m.MessageAttributes?.type.StringValue === "Blog"
        );
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          const body = JSON.parse(message.Body!);
          utilityService.parseJSONFields(body);
          await translateBlogs(body);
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
export default translateBlogResponse;
