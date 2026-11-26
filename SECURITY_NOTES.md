# SA: Code quality and paradigms (Security Basics)

**Separation of concerns / SOLID.** The authentication implementation follows the layered architecture from Milestone 1: routes → controllers → services → repositories. The controller handles HTTP requests and responses, the service handles password verification and JWT generation, and the repositories handle database queries. Each component has a single responsibility (S). Authentication, role authorization and ownership are implemented as reusable middleware, allowing new protected routes to be added without modifying the existing security middleware (O).

**Declarative style.** The role authorization middleware uses `includes()` to check permitted roles. SQL queries declare which user and booking records to retrieve. React conditionally renders the login or browse page based on authentication state.

**Imperative style.** The authentication service uses step-by-step credential validation, password verification and JWT generation. The ownership middleware uses guard clauses to reject unauthorized requests.

**Testing and TDD.** Authentication tests were committed before implementation in commit `05862fd`. Tests cover successful login, invalid credentials, missing credentials, invalid tokens, role restrictions and booking ownership. All 20 backend tests passed, including the six original browse and service tests.

**Security.** Passwords are hashed using bcrypt with a salt cost of 12. JWTs are signed using HS256 and expire after one hour. Secrets are stored in an ignored `.env` file. Parameterized SQL queries prevent SQL injection in the authentication and ownership repositories. Authentication middleware returns 401, while authorization middleware returns 403 for insufficient permissions.

**Frontend integration.** The React application includes login, logout, user information and authenticated slot requests. JWTs are stored in React memory rather than persistent browser storage.

**Integration dependency.** Booking ownership middleware has been implemented and tested independently. Integration into the actual booking viewing and cancellation endpoints is pending KT's booking workflow.