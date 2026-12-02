// Boolean tag query: AND, OR, NOT, parentheses, "quoted tags". Returns predicate(Set<lowercase tag>).
export class QueryError extends Error { constructor(match) { super(match); this.name = "QueryError"; } }

// Tokenizes a boolean tag query string into an array of tokens for parsing.
// The tokens can be tags, logical operators (AND, OR, NOT), or parentheses for grouping.
// Example usage:
// const tokens = tokenize('biology AND (cells OR "human body")');
// The resulting tokens array will contain objects representing each token in the query.
function tokenize(query) 
{
  //check if odd number of quotes in the query string, if so throw QueryError
  if ((query.match(/"/g) || []).length % 2) //divisible by 2 means even number of quotes, if not then odd number of quotes
    throw new QueryError("Unmatched quote"); 

  //initialize an empty array to hold the tokens extracted from the query string
  const output_arr = [];

  // If the match is a quoted tag, a left parenthesis, a right parenthesis, or a logical operator, 
  // create a token object and add it to the output array.
  for (const match of query.matchAll(/"([^"]*)"|\(|\)|[^\s()"]+/g)) 
  {
    // If the match is a quoted tag, create a token object for it and add it to the output array.
    if (match[1] !== undefined) 
      output_arr.push({ t: "tag", v: match[1].trim().toLowerCase() });

    // If the match is a left parenthesis, create a token object for it and add it to the output array as l
    else if (match[0] === "(") 
      output_arr.push({ t: "l" });

    // If the match is a right parenthesis, create a token object for it and add it to the output array as r
    else if (match[0] === ")") 
      output_arr.push({ t: "r" });

    // If the match is a logical operator (AND, OR, NOT), create a token object for it and add it to the output array as op
    // t = token type, v = value of the token
    else if (["AND", "OR", "NOT"].includes(match[0])) 
      output_arr.push({ t: "op", v: match[0] });
    
    // If the match is none of the above, treat it as a tag and create a token object for it, adding it to the output array.
    else 
      output_arr.push({ t: "tag", v: match[0].toLowerCase() });
  }
  return output_arr;
}

// Parses a boolean tag query string and returns a predicate function that checks if a given set of tags satisfies the query.
// The query can include logical operators (AND, OR, NOT), parentheses for grouping, and quoted tags for multi-word tags.
// Example usage:
// const matches = parseQuery('biology AND (cells OR "human body")');
// const result = matches(new Set(["biology", "cells"])); // returns true
export function parseQuery(query) 
{
  // Check if the input query is a string; if not, throw a QueryError
  if (typeof query !== "string") throw new QueryError("Query must be a string");

  // If the query is empty or contains only whitespace, return a predicate that matches any set of tags
  if (!query.trim()) return () => true;

  // Tokenize the query string into an array of tokens for parsing
  const tk = tokenize(query);

  // Initialize the position index for parsing the tokens
  let pos = 0;

  // function tocheck if the current token is an operator with the specified value
  const isOp = v => tk[pos]?.t === "op" && tk[pos].v === v;

  // Recursive descent parser functions for handling the logical structure of the query
  const or = () => 
  {
    // Start with the left-hand side of the OR expression by calling the 'and' function
    let a = and();

    // While the current token is an OR operator, continue parsing the right-hand side of the OR expression 
    while (isOp("OR")) 
    {
      pos++;
      // Store the left-hand side predicate and parse the right-hand side using the 'and' function
      const l = a;
      // Parse the right-hand side of the OR expression
      const r = and();
      // Combine the left and right predicates into a new predicate that returns true if either side matches
      a = (s) => l(s) || r(s);
    }
    // Return the combined predicate for the OR expression
    return a;
  };

  // Recursive descent parser function for handling AND expressions
  const and = () => 
  { 
    // Start with the left-hand side of the AND expression by calling the 'not' function
    let a = not(); 
    
    // While the current token is an AND operator, continue parsing the right-hand side of the AND expression
    while (isOp("AND")) 
    { 
      pos++; 

      // Store the left-hand side predicate and parse the right-hand side using the 'not' function
      const l = a;
      // Parse the right-hand side of the AND expression
      const r = not(); 
      // Combine the left and right predicates into a new predicate that returns true only if both sides match
      a = s => l(s) && r(s); 
    } 
    // Return the combined predicate for the AND expression
    return a; 
  };

  // Recursive descent parser function for handling NOT expressions
  const not = () => 
  { 
    // If the current token is a NOT operator, parse the following expression and return a predicate that negates its result
    if (isOp("NOT")) 
    { 
      pos++; 
      // Parse the expression following the NOT operator
      const i = not(); 
      // Return a predicate that negates the result of the parsed expression
      return s => !i(s); 
    } 
    // If the current token is not a NOT operator, parse the primary expression (tag or parenthesized expression)
    return prim(); 
  };

  // Recursive descent parser function for handling primary expressions (tags or parenthesized expressions)
  const prim = () => 
  {
    // Check if there are any tokens left to parse
    const current = tk[pos];

    // If there are no tokens left, throw a QueryError indicating an unexpected end of the query
    if (!current) 
      throw new QueryError("Unexpected end of query");

    // If the current token is a tag, return a predicate that checks if the tag is present in the given set of tags
    if (current.t === "tag") 
    { 
      pos++;
      // Return a predicate function that checks if the given set of tags contains the specified tag
      return s => s.has(current.v); 
    }

    // If the current token is a left parenthesis, parse the expression inside the parentheses
    if (current.t === "l") 
    {
      // Move past the left parenthesis token
      pos++; 
      // Parse the expression inside the parentheses by calling the 'or' function
      const i = or();

      // After parsing the expression, check if the next token is a right parenthesis; if not, throw a QueryError
      if (tk[pos]?.t !== "r") 
        throw new QueryError("Unmatched parenthesis");

      // Move past the right parenthesis token
      pos++;
      // Return the predicate for the expression inside the parentheses
      return i;
    }
    // If the current token is neither a tag nor a left parenthesis, throw QueryError indicating an unexpected token
    throw new QueryError("Unexpected token");
  };

  // Start parsing the query by calling the 'or' function, which handles the highest level of precedence in the logical structure
  const p = or();
  // After parsing, check if there are any remaining tokens; if so, throw a QueryError indicating an unexpected token
  if (pos < tk.length) 
    throw new QueryError("Unexpected token");

  // Return the final predicate function that can be used to evaluate sets of tags against the parsed query
  return p;
}
