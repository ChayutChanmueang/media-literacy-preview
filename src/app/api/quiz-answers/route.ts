import { NextRequest, NextResponse } from "next/server";
import { insertRow } from "@/lib/dataApi";

type QuizAnswerInput = {
  attempt_id: string;
  question_id: string;
  selected_option_id: string;
  is_correct: boolean;
};

function answerRow(answer: QuizAnswerInput) {
  return {
    attempt_id: answer.attempt_id,
    question_id: answer.question_id,
    selected_option_id: answer.selected_option_id,
    is_correct: answer.is_correct,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json();

    if (Array.isArray(body)) {
      const answers = await insertRow<Record<string, unknown>[]>("quiz_answers", body.map(answerRow));
      return NextResponse.json({ success: true, answers }, { status: 201 });
    }

    const answer = await insertRow<Record<string, unknown>[]>("quiz_answers", answerRow(body as QuizAnswerInput));
    return NextResponse.json({ success: true, answer: answer[0] }, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/quiz-answers:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
