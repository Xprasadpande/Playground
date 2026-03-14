"use strict";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "has",
  "have",
  "how",
  "in",
  "into",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "that",
  "the",
  "their",
  "there",
  "these",
  "this",
  "to",
  "using",
  "uses",
  "was",
  "were",
  "when",
  "where",
  "which",
  "with"
]);

const PHRASE_REPLACEMENTS = [
  [/carbon dioxide/gi, "carbon-dioxide"],
  [/by product/gi, "by-product"],
  [/take place/gi, "occur"],
  [/takes place/gi, "occurs"],
  [/gives off/gi, "releases"],
  [/given out/gi, "released"],
  [/comes out/gi, "released"],
  [/lets out/gi, "releases"],
  [/food for the plant/gi, "glucose"],
  [/food/gi, "glucose"],
  [/plastids containing chlorophyll/gi, "chloroplasts"],
  [/chlorophyll containing plastids/gi, "chloroplasts"]
];

const SYNONYM_GROUPS = [
  ["occur", ["occur", "occurs", "happen", "happens", "place"]],
  ["chloroplast", ["chloroplast", "chloroplasts", "plastid", "plastids"]],
  ["chlorophyll", ["chlorophyll", "pigment"]],
  ["sunlight", ["sunlight", "light", "solar"]],
  ["absorb", ["absorb", "absorbs", "absorbed", "capture", "captures", "trap", "traps"]],
  ["use", ["use", "uses", "using", "utilize", "utilizes", "utilise", "utilises"]],
  ["carbon-dioxide", ["carbon-dioxide", "co2"]],
  ["water", ["water", "h2o"]],
  ["glucose", ["glucose", "sugar"]],
  ["produce", ["produce", "produces", "produced", "make", "makes", "making", "create", "creates", "created", "form", "forms", "generate", "generates", "generated"]],
  ["release", ["release", "releases", "released", "emit", "emits", "emitted", "expel", "expels", "output"]],
  ["oxygen", ["oxygen", "o2"]],
  ["photosynthesis", ["photosynthesis", "photosynthetic", "photosynthesi"]],
  ["energy", ["energy", "power"]]
];

const SYNONYM_LOOKUP = new Map();
for (const [canonical, variants] of SYNONYM_GROUPS) {
  for (const variant of variants) {
    SYNONYM_LOOKUP.set(variant, canonical);
  }
}

function sanitizeText(text) {
  let result = String(text || "").replace(/\r/g, " ").trim();
  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function stemToken(token) {
  if (token.length <= 3) {
    return token;
  }

  if (token.endsWith("ies") && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }

  if (token.endsWith("ing") && token.length > 5) {
    return token.slice(0, -3);
  }

  if (token.endsWith("ed") && token.length > 4) {
    return token.slice(0, -2);
  }

  if (token.endsWith("es") && token.length > 4) {
    return token.slice(0, -2);
  }

  if (token.endsWith("s") && token.length > 4) {
    return token.slice(0, -1);
  }

  return token;
}

function canonicalizeToken(token) {
  let cleaned = String(token || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");

  if (!cleaned) {
    return "";
  }

  if (SYNONYM_LOOKUP.has(cleaned)) {
    return SYNONYM_LOOKUP.get(cleaned);
  }

  cleaned = stemToken(cleaned);
  return SYNONYM_LOOKUP.get(cleaned) || cleaned;
}

function tokenize(text) {
  return sanitizeText(text)
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map(canonicalizeToken)
    .filter((token) => token && !STOP_WORDS.has(token));
}

function uniqueTokens(text) {
  return [...new Set(tokenize(text))];
}

function sentenceSplit(text) {
  return sanitizeText(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function splitSentenceIntoClaims(sentence) {
  const chunks = String(sentence || "")
    .replace(/\s*;\s*/g, ". ")
    .replace(/\s*,\s+(where|which|while|because)\s+/gi, ". ")
    .split(/\.\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const refined = [];

  for (const chunk of chunks) {
    const splitByAction = chunk.split(
      /\s+\band\s+(?=(?:releases?|release|produces?|produce|absorbs?|absorb|uses?|use|requires?|require|stores?|store|creates?|create|contains?|contain|makes?|make)\b)/i
    );

    for (const piece of splitByAction) {
      const normalized = piece.replace(/[.]+$/g, "").trim();
      if (!normalized) {
        continue;
      }
      refined.push(normalized);
    }
  }

  return refined;
}

function parseRubric(rubricText) {
  const lines = String(rubricText || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const items = lines
    .map((line, index) => {
      const explicitMatch = line.match(/^(.*?)(?:=|:|-)\s*(\d+(?:\.\d+)?)\s*(?:marks?|points?)?$/i);
      if (explicitMatch) {
        return {
          id: `rubric-${index + 1}`,
          label: explicitMatch[1].trim(),
          weight: Number(explicitMatch[2])
        };
      }

      const trailingMatch = line.match(/^(.*?)\s+(\d+(?:\.\d+)?)\s*(?:marks?|points?)$/i);
      if (trailingMatch) {
        return {
          id: `rubric-${index + 1}`,
          label: trailingMatch[1].trim(),
          weight: Number(trailingMatch[2])
        };
      }

      return null;
    })
    .filter(Boolean);

  if (!items.length) {
    return {
      items: [],
      totalMarks: 10
    };
  }

  return {
    items,
    totalMarks: items.reduce((sum, item) => sum + item.weight, 0)
  };
}

function extractClaims(modelAnswer, rubric) {
  const claims = [];
  const seen = new Set();
  const sourceSentences = sentenceSplit(modelAnswer);

  sourceSentences.forEach((sentence) => {
    const pieces = splitSentenceIntoClaims(sentence);
    pieces.forEach((piece) => {
      const compact = piece.replace(/\s+/g, " ").trim();
      const fingerprint = compact.toLowerCase();
      if (compact.length < 12 || seen.has(fingerprint)) {
        return;
      }
      seen.add(fingerprint);
      claims.push({
        id: `claim-${claims.length + 1}`,
        text: compact,
        keywords: uniqueTokens(compact)
      });
    });
  });

  if (!claims.length && rubric.items.length) {
    rubric.items.forEach((item, index) => {
      claims.push({
        id: `claim-${index + 1}`,
        text: item.label,
        keywords: uniqueTokens(item.label)
      });
    });
  }

  if (!claims.length) {
    claims.push({
      id: "claim-1",
      text: String(modelAnswer || "").trim() || "Reference answer",
      keywords: uniqueTokens(modelAnswer)
    });
  }

  return claims;
}

function overlapScore(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) {
    return 0;
  }

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;

  setA.forEach((token) => {
    if (setB.has(token)) {
      intersection += 1;
    }
  });

  const union = new Set([...setA, ...setB]).size;
  return union ? intersection / union : 0;
}

function allocateWeights(claims, rubric) {
  if (!rubric.items.length) {
    const evenWeight = Number((rubric.totalMarks / claims.length).toFixed(2));
    return claims.map((claim, index) => ({
      ...claim,
      weight: index === claims.length - 1
        ? Number((rubric.totalMarks - evenWeight * (claims.length - 1)).toFixed(2))
        : evenWeight,
      rubricLabel: "Reference coverage"
    }));
  }

  const buckets = rubric.items.map((item) => ({
    ...item,
    keywords: uniqueTokens(item.label),
    claims: []
  }));

  claims.forEach((claim, index) => {
    let bestBucket = buckets[0];
    let bestScore = -1;

    for (const bucket of buckets) {
      const score = overlapScore(claim.keywords, bucket.keywords);
      if (score > bestScore) {
        bestScore = score;
        bestBucket = bucket;
      }
    }

    if (bestScore <= 0) {
      bestBucket = buckets[index % buckets.length];
    }

    bestBucket.claims.push(claim);
  });

  const weightedClaims = [];
  buckets.forEach((bucket) => {
    const bucketClaims = bucket.claims.length ? bucket.claims : [{
      id: `claim-synthetic-${bucket.id}`,
      text: bucket.label,
      keywords: uniqueTokens(bucket.label)
    }];

    const evenWeight = Number((bucket.weight / bucketClaims.length).toFixed(2));

    bucketClaims.forEach((claim, index) => {
      weightedClaims.push({
        ...claim,
        weight: index === bucketClaims.length - 1
          ? Number((bucket.weight - evenWeight * (bucketClaims.length - 1)).toFixed(2))
          : evenWeight,
        rubricLabel: bucket.label
      });
    });
  });

  return weightedClaims;
}

function classifyCoverage(score, coverage) {
  if (score >= 0.76 || coverage >= 0.72) {
    return { label: "Matched", value: 1 };
  }

  if (score >= 0.45 || coverage >= 0.4) {
    return { label: "Partial", value: 0.5 };
  }

  return { label: "Missing", value: 0 };
}

function relevanceCheck(question, modelAnswer, studentAnswer) {
  const answerTokens = uniqueTokens(studentAnswer);
  if (answerTokens.length < 3) {
    return {
      score: 0.04,
      label: "Very low",
      flagged: true,
      reason: "The submission is too short to judge reliably."
    };
  }

  const questionTokens = uniqueTokens(question);
  const modelTokens = uniqueTokens(modelAnswer);
  const questionOverlap = overlapScore(answerTokens, questionTokens);
  const modelOverlap = overlapScore(answerTokens, modelTokens);
  const score = Number((questionOverlap * 0.4 + modelOverlap * 0.6).toFixed(2));

  if (score < 0.08) {
    return {
      score,
      label: "Low",
      flagged: true,
      reason: "The answer appears off-topic compared with the question and reference answer."
    };
  }

  if (score < 0.18) {
    return {
      score,
      label: "Borderline",
      flagged: false,
      reason: "Some overlap is present, but the answer may be incomplete or loosely connected."
    };
  }

  return {
    score,
    label: "Relevant",
    flagged: false,
    reason: "The answer is semantically aligned with the expected topic."
  };
}

function evaluateClaim(claim, studentSentences, studentAnswer) {
  const claimTokens = claim.keywords.length ? claim.keywords : uniqueTokens(claim.text);
  let best = {
    score: 0,
    coverage: 0,
    evidence: "",
    matchedKeywords: []
  };

  const candidates = [...studentSentences, sanitizeText(studentAnswer)];

  candidates.forEach((candidate) => {
    const candidateTokens = uniqueTokens(candidate);
    const matchedKeywords = claimTokens.filter((token) => candidateTokens.includes(token));
    const coverage = claimTokens.length ? matchedKeywords.length / claimTokens.length : 0;
    const semantic = overlapScore(claimTokens, candidateTokens);
    const score = coverage * 0.72 + semantic * 0.28;

    if (score > best.score) {
      best = {
        score,
        coverage,
        evidence: candidate.trim(),
        matchedKeywords
      };
    }
  });

  const classification = classifyCoverage(best.score, best.coverage);
  return {
    ...claim,
    awardedMarks: Number((claim.weight * classification.value).toFixed(2)),
    confidence: Number(best.score.toFixed(2)),
    coverage: Number(best.coverage.toFixed(2)),
    evidence: best.evidence,
    matchedKeywords: best.matchedKeywords,
    status: classification.label,
    scoreValue: classification.value
  };
}

function buildFeedback(question, claims, relevance, totals) {
  const matched = claims.filter((claim) => claim.status === "Matched");
  const partial = claims.filter((claim) => claim.status === "Partial");
  const missing = claims.filter((claim) => claim.status === "Missing");

  const strengths = matched.slice(0, 3).map((claim) => `Covered: ${claim.text}`);
  const improvements = partial.slice(0, 3).map((claim) => `Develop further: ${claim.text}`);
  const misses = missing.slice(0, 3).map((claim) => `Missing: ${claim.text}`);

  let summary = "The answer needs significant improvement.";
  if (totals.percentage >= 85) {
    summary = "Excellent coverage with only minor gaps.";
  } else if (totals.percentage >= 65) {
    summary = "Good overall understanding with a few gaps to close.";
  } else if (totals.percentage >= 40) {
    summary = "Some relevant understanding is present, but several key points are underdeveloped.";
  }

  if (relevance.flagged) {
    summary = `${summary} The submission was also flagged for low topical relevance.`;
  }

  return {
    overallComment: [
      summary,
      `Question focus: ${question.trim()}`,
      relevance.reason
    ].join(" "),
    strengths,
    improvements,
    misses
  };
}

function analyzeExam(question, modelAnswer, rubricText) {
  const rubric = parseRubric(rubricText);
  const rawClaims = extractClaims(modelAnswer, rubric);
  const weightedClaims = allocateWeights(rawClaims, rubric);

  return {
    totalMarks: rubric.totalMarks,
    rubricItems: rubric.items,
    claims: weightedClaims
  };
}

function gradeAnswer({ question, modelAnswer, rubricText, studentAnswer }) {
  const examAnalysis = analyzeExam(question, modelAnswer, rubricText);
  const relevance = relevanceCheck(question, modelAnswer, studentAnswer);
  const studentSentences = sentenceSplit(studentAnswer);

  const evaluatedClaims = examAnalysis.claims.map((claim) =>
    evaluateClaim(claim, studentSentences, studentAnswer)
  );

  const score = Number(
    evaluatedClaims.reduce((sum, claim) => sum + claim.awardedMarks, 0).toFixed(2)
  );
  const maxScore = Number(examAnalysis.totalMarks.toFixed(2));
  const percentage = maxScore ? Math.round((score / maxScore) * 100) : 0;
  const feedback = buildFeedback(question, evaluatedClaims, relevance, { percentage });

  return {
    score,
    maxScore,
    percentage,
    relevance,
    rubricItems: examAnalysis.rubricItems,
    claims: evaluatedClaims,
    feedback
  };
}

module.exports = {
  analyzeExam,
  gradeAnswer
};
