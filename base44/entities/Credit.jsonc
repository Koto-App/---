rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /lapski_accounts/{doc}     { allow read, write: if true; }
    match /lapski_cards/{doc}        { allow read, write: if true; }
    match /lapski_transactions/{doc} { allow read, write: if true; }
    match /lapski_businesses/{doc}   { allow read, write: if true; }
    match /lapski_terminals/{doc}    { allow read, write: if true; }
    match /lapski_payments/{doc}     { allow read, write: if true; }
    match /lapski_credits/{doc}      { allow read, write: if true; }
    match /lapski_deposits/{doc}     { allow read, write: if true; }
    match /lapski_notifications/{doc}{ allow read, write: if true; }
    match /lapski_meta/{doc}         { allow read, write: if true; }
  }
}