import AWS from "aws-sdk";
import config from "../config";
import Logger from "./logger";
import LooseObject from "../types/LooseObject";

class TranslationMessageBroker {
  private sqs: AWS.SQS;
  constructor() {
    if (!config.sqs.translation_queue_url) {
      Logger.alert("Please add translation queue URL in env variables");
      process.exit(0);
    }
    // Configure the region
    AWS.config.update({ region: "ap-south-1" });
    // Create an SQS service object
    this.sqs = new AWS.SQS({ apiVersion: "2012-11-05" });
  }

  public async sendMessage(
    payload: LooseObject,
    messageAttributes?: LooseObject
  ) {
    let sqsOrderData = {
      MessageBody: JSON.stringify(payload),
      MessageGroupId: "Translation",
      QueueUrl: config.sqs.translation_queue_url!,
      MessageAttributes: messageAttributes,
    };

    return this.sqs
      .sendMessage(sqsOrderData)
      .promise()
      .then((data) => {
        Logger.info(`Message sent to SQS | ID: ${data.MessageId}`);
      })
      .catch((err) => {
        Logger.alert(`Message not sent to SQS | ERROR: ${err}`);
      });
  }

  public async receiveMessage() {
    return await this.sqs
      .receiveMessage({
        QueueUrl: config.sqs.translation_queue_url!,
        AttributeNames: ["All"], // Retrieve all message attributes
        MessageAttributeNames: ["All"], // Retrieve all custom message attributes
        MaxNumberOfMessages: 10,
      })
      .promise();
  }

  public async deleteMessage(receiptHandle: string | undefined) {
    try {
      if (receiptHandle)
        return this.sqs.deleteMessage(
          {
            QueueUrl: config.sqs.translation_queue_url!,
            ReceiptHandle: receiptHandle,
          },
          (err, _data) => {
            if (err) {
              Logger.error("ERROR deleting message:", err);
            } else {
              Logger.info("Message deleted successfully");
            }
          }
        );
    } catch (err) {
      Logger.error("ERROR deleting message:", err);
    }
  }
}

export default TranslationMessageBroker;
