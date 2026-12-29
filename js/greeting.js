// ログイン時のエスの挨拶
export async function startEsLoginGreeting({
  thinking,
  getAIReply,
  showEsReply
}) {
  try {
    if (thinking) {
      thinking.style.display = "block";
    }

    const data = await getAIReply(
      "ログインしてきたお前に、エスから自然に最初の一言をかけて。短く話しかけて。"
    );

    if (thinking) {
      thinking.style.display = "none";
    }

    showEsReply(data.reply);

  } catch (error) {
    console.error("ログイン挨拶エラー:", error);

    if (thinking) {
      thinking.style.display = "none";
    }
  }
}
