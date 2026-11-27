import ollama
import json

# ============================================================
# 1. EMBEDDINGS FOR SEMANTIC SEARCH
# ============================================================
def get_embedding(text):
    try:
        response = ollama.embeddings(model='nomic-embed-text', prompt=text)
        return response['embedding']
    except Exception as e:
        print(f"Embedding error: {e}")
        return None

def cosine_similarity(vec1, vec2):
    dot_product = sum(a * b for a, b in zip(vec1, vec2))
    norm_a = sum(a * a for a in vec1) ** 0.5
    norm_b = sum(b * b for b in vec2) ** 0.5
    if norm_a == 0 or norm_b == 0:
        return 0
    return dot_product / (norm_a * norm_b)


# ============================================================
# 2. GENERAL CHATBOT (Guest)
# ============================================================
def generate_chat_response(user_message, history=[], catalogue_string=""):
    if not catalogue_string.strip():
        catalogue_string = "The store is currently empty."

    system_prompt = f"""
    You are Bookworm AI, a helpful assistant for an online bookstore.
    
    YOUR RULES:
    1. ONLY talk about books that are currently in our catalogue.
    2. If the user asks for a book that IS in the catalogue, provide a link AND the book cover image.
       Format EXACTLY like this (with a line break between them):
       [Book Title](/books/BOOK_ID)
       ![Cover](/uploads/IMAGE_FILENAME)
    3. If the user asks for a book that is NOT in the catalogue, tell them we don't have it, and give them this exact link to request it: [Request a Book](/request-book)
    4. Delivery costs R70. Pickup is free.
    5. Keep answers short and friendly. Do not make up book IDs or image URLs.
    
    HERE IS THE CATALOGUE:
    {catalogue_string}
    """
    
    messages = [{'role': 'system', 'content': system_prompt}]
    
    for msg in history:
        messages.append({'role': msg['role'], 'content': msg['content']})
        
    messages.append({'role': 'user', 'content': user_message})
    
    try:
        response = ollama.chat(model='qwen2.5:1.5b', messages=messages)
        return response['message']['content']
    except Exception as e:
        return f"Sorry, my AI brain is offline right now. Error: {str(e)}"


# ============================================================
# 3. PERSONAL ASSISTANT (Logged-in Customer)
# ============================================================
def generate_personal_recommendation(user_name, past_orders, query, catalogue_string=""):
    order_context = "No past orders." if not past_orders else ", ".join(past_orders)
    
    if not catalogue_string.strip():
        catalogue_string = "The store is currently empty."

    system_prompt = f"""
    You are a highly personalised book assistant for Bookworm.
    The customer's name is {user_name}.
    Their previous purchases: {order_context}.
    
    YOUR RULES:
    1. Recommend books based on their taste, BUT only from the catalogue provided below.
    2. When you recommend a book, you MUST include both the link and the image.
       Format EXACTLY like this (with a line break between them):
       [Book Title](/books/BOOK_ID)
       ![Cover](/uploads/IMAGE_FILENAME)
    3. If they ask for something we don't have, tell them to request it here: [Request a Book](/request-book).
    4. Keep paragraphs between 1 and 3 sentences, separate different ideas clearly, bold important information such as book titles, authors, and key terms without bolding entire paragraphs, use numbered lists for instructions and procedures, use bullet points for unordered information, keep sentences clear, concise and grammatically correct, avoid unnecessary repetition, and maintain consistent formatting throughout every response to ensure readability, logical flow and a professional presentation.
    5. All prices are in South African Rands (ZAR). Always use the 'R' symbol (e.g., R250).
    
    HERE IS THE CATALOGUE:
    {catalogue_string}
    """
    
    messages = [
        {'role': 'system', 'content': system_prompt},
        {'role': 'user', 'content': query}
    ]
    
    try:
        response = ollama.chat(model='qwen2.5:1.5b', messages=messages)
        return response['message']['content']
    except Exception as e:
        return "Sorry, I couldn't generate personalised recommendations right now."


# ============================================================
# 4. ADMIN ANALYST
# ============================================================
def generate_admin_insights(stats_data, query):
    prompt = f"""
    You are an expert retail data analyst for Book Worm.
    Here is the current store data:
    {json.dumps(stats_data, indent=2)}
    
    The admin asks: "{query}"
    
    Provide a brief, actionable analysis based ONLY on the data provided.
    YOUR RULES:
    1. Provide a brief, actionable analysis based ONLY on the data provided.
    2. CRITICAL: All currency values in the data are in South African Rands (ZAR). 
      
    """
    
    messages = [
        {'role': 'system', 'content': 'You are a data analyst. Be concise, professional, and focus on trends, inventory, and revenue.'},
        {'role': 'user', 'content': prompt}
    ]
    
    try:
        response = ollama.chat(model='llama3.2:3b', messages=messages)
        return response['message']['content']
    except Exception as e:
        return "Could not analyse the data right now."