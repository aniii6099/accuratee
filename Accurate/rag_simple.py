# ===============================  
# 1. Load Environment Variables
# ===============================
import os
import requests
from dotenv import load_dotenv
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from supabase import create_client
from datetime import datetime, timedelta
import json

# Ensure kaleido is installed
try:
    import kaleido
except ImportError:
    print("⚠️ Please install kaleido: pip install kaleido")

os.makedirs("charts", exist_ok=True)
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")

if not SUPABASE_URL or not SUPABASE_KEY or not OPENROUTER_API_KEY:
    raise ValueError("⚠️ Please set SUPABASE_URL, SUPABASE_KEY, and OPENROUTER_API_KEY in .env")

# ===============================  
# 2. Connect to Supabase
# ===============================
supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# ===============================  
# 3. Schema Snapshot
# ===============================
SCHEMA = {
    "order_request": ["order_id", "orderpackageid", "ordersubjectid", "ordercompanycode",
                      "order_status", "order_packagecode", "order_request_time", "order_received_time"],
    "search_status": ["status_code", "status"],
    "search_type": ["search_type_code", "search_type", "search_type_category"],
    "subject": ["subject_id", "subject_name", "subject_alias", "subject_contact",
                "subject_address1", "subject_address2", "sbj_city"],
    "package": ["package_code", "package_name", "package_price", "comp_code"],
    "company": ["comp_id", "comp_name", "comp_code"]
}
TABLES = list(SCHEMA.keys())

# ===============================  
# 4. Simple Query Interpreter (No ChromaDB)
# ===============================
def interpret_query_simple(user_query: str):
    """Simple keyword-based query interpretation"""
    query_lower = user_query.lower()
    
    # Map keywords to tables
    table_keywords = {
        "order": "order_request",
        "request": "order_request", 
        "orders": "order_request",
        "subject": "subject",
        "subjects": "subject",
        "person": "subject",
        "people": "subject",
        "company": "company",
        "companies": "company",
        "package": "package",
        "packages": "package",
        "search": "search_status",
        "status": "search_status",
        "type": "search_type"
    }
    
    # Find the best matching table
    best_table = None
    best_score = 0
    
    for keyword, table in table_keywords.items():
        if keyword in query_lower:
            best_table = table
            best_score += 1
    
    # If no specific table found, default to order_request
    if not best_table:
        best_table = "order_request"
    
    # Map keywords to columns
    column_keywords = {
        "status": "order_status",
        "completed": "order_status",
        "pending": "order_status",
        "name": "subject_name",
        "company": "comp_name",
        "package": "package_name",
        "price": "package_price",
        "time": "order_request_time",
        "date": "order_request_time"
    }
    
    relevant_columns = []
    for keyword, column in column_keywords.items():
        if keyword in query_lower:
            relevant_columns.append(column)
    
    return {"table": best_table, "columns": relevant_columns}

# ===============================  
# 5. Chart Generation Functions
# ===============================
def generate_chart_data(df, column, chart_type, table_name):
    """Generate chart data for frontend display"""
    
    if chart_type == "line":
        # For line charts, we need time series data or numeric progression
        if pd.api.types.is_numeric_dtype(df[column]):
            # If numeric, create a simple line chart
            data = df[column].value_counts().sort_index()
            labels = [str(x) for x in data.index.tolist()]
            values = data.values.tolist()
        else:
            # For categorical data, count occurrences
            data = df[column].value_counts()
            labels = data.index.tolist()
            values = data.values.tolist()
    
    elif chart_type == "bar":
        # Bar chart - count occurrences
        data = df[column].value_counts()
        labels = data.index.tolist()
        values = data.values.tolist()
    
    elif chart_type == "pie":
        # Pie chart - count occurrences
        data = df[column].value_counts()
        labels = data.index.tolist()
        values = data.values.tolist()
    
    else:
        # Default to bar chart
        data = df[column].value_counts()
        labels = data.index.tolist()
        values = data.values.tolist()
    
    return {
        'type': 'chart',
        'chart_type': chart_type,
        'title': f'{chart_type.title()} Chart of {column}',
        'labels': labels,
        'data': values,
        'column': column,
        'table': table_name,
        'total_records': len(df),
        'message': f'Generated {chart_type} chart for {column} from {table_name} table'
    }

# ===============================  
# 5. Fetch + Analyze Data
# ===============================
def fetch_and_answer(query: str):
    decision = interpret_query_simple(query)
    table, cols = decision.get("table"), decision.get("columns", [])
    
    if not table or table not in TABLES:
        print("🙏 Sorry, I can't answer that request with the current database.")
        return
    
    try:
        response = supabase.table(table).select("*").limit(1000).execute()
        if not response.data:
            print(f"⚠️ No data in table {table}")
            return
        
        df = pd.DataFrame(response.data)
        query_lower = query.lower()
        
        # ===============================  
        # Handle counts
        # ===============================
        if "number of" in query_lower or "count" in query_lower:
            if "completed" in query_lower and "order_status" in df.columns:
                count_val = df[df["order_status"].str.lower() == "completed"].shape[0]
            elif "education verification" in query_lower and "subject_id" in df.columns:
                count_val = df.shape[0]
            else:
                count_val = len(df)
            print(f"\n💡 Answer:\nThere are {count_val} records")
            return
        
        # ===============================  
        # Handle unique values
        # ===============================
        if "unique" in query_lower:
            col = cols[0] if cols else df.columns[0]
            unique_vals = df[col].drop_duplicates().tolist()
            print(f"\n💡 Answer:\nUnique values in '{col}': {unique_vals}")
            return
        
        # ===============================  
        # Handle chart generation requests
        # ===============================
        if any(keyword in query_lower for keyword in ["chart", "graph", "plot", "bar", "line", "visualization"]):
            chart_type = "bar"  # default
            if "line" in query_lower:
                chart_type = "line"
            elif "bar" in query_lower:
                chart_type = "bar"
            elif "pie" in query_lower:
                chart_type = "pie"
            
            # Determine what to chart
            if cols:
                chart_column = cols[0]
            else:
                # Find the best column to chart
                numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
                categorical_cols = df.select_dtypes(include=['object']).columns.tolist()
                
                if chart_type == "line" and numeric_cols:
                    chart_column = numeric_cols[0]
                elif categorical_cols:
                    chart_column = categorical_cols[0]
                else:
                    chart_column = df.columns[0]
            
            chart_data = generate_chart_data(df, chart_column, chart_type, table)
            return chart_data
        
        # ===============================  
        # Handle distributions
        # ===============================
        if "distribution" in query_lower:
            col = cols[0] if cols else df.columns[0]
            if pd.api.types.is_numeric_dtype(df[col]):
                plt.figure(figsize=(8,5))
                sns.histplot(df[col], kde=True, bins=20)
                plt.title(f"Distribution of {col}")
                path = f"charts/{table}_{col}_hist.png"
                plt.savefig(path, bbox_inches="tight")
                plt.close()
                print(f"\n💡 Answer:\nHistogram saved: {path}")
            else:
                plt.figure(figsize=(8,5))
                sns.countplot(y=df[col], order=df[col].value_counts().index)
                plt.title(f"Distribution of {col}")
                path = f"charts/{table}_{col}_dist.png"
                plt.savefig(path, bbox_inches="tight")
                plt.close()
                print(f"\n💡 Answer:\nDistribution chart saved: {path}")
            return
        
        # ===============================  
        # Handle time filters like "since yesterday"
        # ===============================
        if "since yesterday" in query_lower:
            time_cols = [c for c in df.columns if "time" in c]
            if time_cols:
                yesterday = datetime.now() - timedelta(days=1)
                df = df[pd.to_datetime(df[time_cols[0]]) >= yesterday]
                print(f"\n💡 Answer:\nRecords since yesterday: {df.shape[0]}")
            return
        
        # ===============================  
        # Default: show sample data
        # ===============================
        sample = df.head().to_dict(orient="records")
        print("\n💡 Answer:\nSample data:")
        for r in sample:
            print(r)
            
    except Exception as e:
        print(f"❌ Error processing query: {e}")

# ===============================  
# 6. Interactive Loop
# ===============================
if __name__ == "__main__":
    print("💡 Ask me questions about the database (type 'bye' to exit).")
    print("✅ Using simplified query interpreter (no ChromaDB required)")
    while True:
        user_query = input("\nEnter your query: ")
        if user_query.strip().lower() == "bye":
            print("👋 Goodbye!")
            break
        fetch_and_answer(user_query)
