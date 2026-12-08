import { NextRequest, NextResponse } from "next/server";
import { selectRows } from "@/lib/dataApi";

type QuizQuestionRow = { id: string } & Record<string, unknown>;
type QuizOptionRow = { question_id: string } & Record<string, unknown>;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (!type || (type !== "pretest" && type !== "posttest")) {
      return NextResponse.json({ error: "Invalid test type" }, { status: 400 });
    }

    const questions = await selectRows<QuizQuestionRow>("quiz_questions", {
      eq: { test_type: type },
      order: { column: "sort_order", ascending: true },
    });

    if (questions.length === 0) return NextResponse.json([]);

    const options = await selectRows<QuizOptionRow>("quiz_options", {
      in: { column: "question_id", values: questions.map((question) => question.id) },
      order: { column: "created_at", ascending: true },
    });

    const quiz = questions.map((question) => ({
      ...question,
      options: options.filter((option) => option.question_id === question.id),
    }));

    return NextResponse.json(quiz);
  } catch (error) {
    console.error("Error in GET /api/quiz-questions:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
