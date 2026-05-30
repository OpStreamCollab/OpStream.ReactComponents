import { FormEvent, useState } from "react";
import { CollabForm } from "opstream-react";
import "./form.css";

// The React twin of OpStream.BlazorComponents' FormEditorDemo.razor.
//
// Notice there is NOTHING collaborative in this markup: plain uncontrolled inputs
// with a `name`, wrapped once in <CollabForm>. The `data-collab-field` wrapper is
// only so the soft-lock badge/outline has a tidy box to attach to.

export function CustomerForm() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  return (
    <div className="customer-form-container">
      <h1>Customer Profile</h1>

      <CollabForm documentId="customer-profile">
        <form onSubmit={handleSubmit}>
          <div className="form-field" data-collab-field>
            <label htmlFor="firstName">First Name</label>
            <input id="firstName" name="firstName" className="form-control" defaultValue="" />
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="lastName">Last Name</label>
            <input id="lastName" name="lastName" className="form-control" defaultValue="" />
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="email">Email Address</label>
            <input id="email" name="email" type="email" className="form-control" defaultValue="" />
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="phone">Phone Number</label>
            <input id="phone" name="phoneNumber" className="form-control" defaultValue="" />
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="address">Street Address</label>
            <input id="address" name="address" className="form-control" defaultValue="" />
          </div>

          <div className="row">
            <div className="form-field col" data-collab-field>
              <label htmlFor="city">City</label>
              <input id="city" name="city" className="form-control" defaultValue="" />
            </div>
            <div className="form-field col" data-collab-field>
              <label htmlFor="state">State</label>
              <select id="state" name="state" className="form-control" defaultValue="">
                <option value="">Select a state...</option>
                <option value="AL">Alabama</option>
                <option value="AK">Alaska</option>
                <option value="AZ">Arizona</option>
                <option value="CA">California</option>
                <option value="FL">Florida</option>
                <option value="NY">New York</option>
                <option value="TX">Texas</option>
                <option value="WA">Washington</option>
              </select>
            </div>
            <div className="form-field col" data-collab-field>
              <label htmlFor="zip">Zip Code</label>
              <input id="zip" name="zipCode" className="form-control" defaultValue="" />
            </div>
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="dob">Date of Birth</label>
            <input id="dob" name="dateOfBirth" type="date" className="form-control" defaultValue="" />
          </div>

          <div className="form-field" data-collab-field>
            <label>Gender</label>
            <div className="radio-options">
              <label><input type="radio" name="gender" value="Male" defaultChecked /> Male</label>
              <label><input type="radio" name="gender" value="Female" /> Female</label>
              <label><input type="radio" name="gender" value="Other" /> Other</label>
            </div>
          </div>

          <div className="form-field" data-collab-field>
            <div className="checkbox-container">
              <input id="isSubscribed" name="isSubscribed" type="checkbox" defaultChecked />
              <label htmlFor="isSubscribed">Subscribe to newsletter</label>
            </div>
          </div>

          <div className="form-field" data-collab-field>
            <label htmlFor="notes">Notes</label>
            <textarea id="notes" name="notes" className="form-control" rows={3} defaultValue="" />
          </div>

          <button type="submit" className="btn-primary">Save Profile</button>
        </form>
      </CollabForm>

      {submitted && (
        <div className="alert-success">
          <strong>Success!</strong> Customer profile has been simulated as saved.
        </div>
      )}
    </div>
  );
}
