import { container } from "../loaders/container";
import logger from "../loaders/logger";
import MessageBroker from "../loaders/messageBroker";
import updateCacheDataInRedis from "./updateCachedDataInRedis";

async function updateCustomPagesCache() {
  const messageBroker = new MessageBroker();
  const utilityService = container.cradle.utilityService;
  const response = (await messageBroker.receiveMessage()).promise();

  response.then(async (res) => {
    try {
      // console.log(res);

      if (res.Messages && res.Messages.length > 0) {
        // Process received messages
        for (let index = 0; index < res.Messages?.length; index++) {
          const message = res.Messages[index];
          logger.info(
            `Message ID: ${message.MessageId} | Source: ${message.MessageAttributes?.actionType?.StringValue}`
          );

          const messageAttributes = message.MessageAttributes;
          const body = JSON.parse(message.Body!);
          utilityService.parseJSONFields(body);
          // console.log(messageAttributes?.url?.StringValue || body?.url);

          await updateCacheDataInRedis(
            messageAttributes?.url?.StringValue || body?.url
          );
          try {
            if (message)
              await messageBroker.deleteMessage(message.ReceiptHandle);
          } catch (err) {
            logger.error(`ERROR deleting message: ${err}`);
          }
        }
      }
    } catch (err) {
      logger.error(`ERROR clearing cache of page: ${err}`);
    }
  });

  //   if (!addLeadbodySchema.validate(body)?.error) {
  //     if (
  //       message.MessageAttributes?.leadSource.StringValue &&
  //       // message.MessageAttributes?.creation_date?.StringValue &&
  //       message.ReceiptHandle
  //     )
  //       try {
  //         await addLeadService.addSeoPpcLeads(
  //           body,
  //           message.MessageAttributes.leadSource.StringValue,
  //           message.MessageAttributes?.creation_date?.StringValue
  //             ? new Date(
  //                 message.MessageAttributes.creation_date.StringValue
  //               )
  //             : new Date()
  //         );

  //         messageBroker.deleteMessage(message.ReceiptHandle);
  //       } catch (err) {
  //         logger.error(`ERROR Storing Lead: ${err}`);
  //       }
  //     else {
  //       logger.error(`ERROR Storing Lead!!!`);
  //     }
  //   } else {
  //     logger.error(
  //       `ERROR Storing Lead: ${JSON.stringify(
  //         addLeadbodySchema.validate(body)?.error
  //       )}`
  //     );
  //   }
  // }
  //   } else {
  //     logger.info("No Lead Message found");
  //   }
  // })
  // const promisedResult = res.Messages.map((message) => {
  //   logger.info(
  //     `Message ID: ${message.MessageId} | Source: ${message.MessageAttributes?.leadSource.StringValue}`
  //   );
  //   const body = JSON.parse(message.Body!);
  //   if (!addLeadbodySchema.validate(body)?.error) {
  //     if (message.MessageAttributes?.leadSource.StringValue)
  //       return addLeadService.addSeoPpcLeads(
  //         body,
  //         message.MessageAttributes.leadSource.StringValue
  //       );
  //   } else {
  //     logger.error(
  //       `ERROR Storing Lead: ${JSON.stringify(
  //         addLeadbodySchema.validate(body)?.error
  //       )}`
  //     );
  //   }
  // });
  // await Promise.all(promisedResult);
  // .catch((err) => {
  //   logger.error(err);
  // });
}
export default updateCustomPagesCache;
